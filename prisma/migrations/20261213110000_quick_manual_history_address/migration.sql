-- Parity gaps closed:
--   * Quick invoices/bills post to synthetic real accounts named QuickInvoice / QuickBill
--     (legacy HBook did the same, hiding them from the account master).
--   * Manual invoices/bills (type 3) are amount + markup % + discount % with no line items.
--   * Credit notes can list the items an account has already bought/sold.
--   * Quick (unlinked) credit notes keep their contact details in QuickCustomerNote / QuickDistributorNote.
--   * Accounts gain the remaining address columns (address 2, country, longitude, latitude).

do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('hb_invoice_save', 'hb_bill_save', 'hb_account_get', 'hb_accounts_list')
  loop
    execute 'drop function ' || r.sig;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Synthetic quick accounts (legacy: accounts literally named QuickInvoice / QuickBill)
-- ---------------------------------------------------------------------------

create or replace function hb_quick_account(p_shop_id text, p_is_customer boolean)
returns text language plpgsql as $$
declare
  v_customer boolean := coalesce(p_is_customer, true);
  v_name text := case when v_customer then 'QuickInvoice' else 'QuickBill' end;
  v_code text := case when v_customer then 'QUICK-INV' else 'QUICK-BILL' end;
  v_id text;
  v_group text;
begin
  select a.id into v_id from "Account" a
  where a."shopId" = p_shop_id and a.code = v_code
  limit 1;
  if v_id is not null then return v_id; end if;

  select g.id into v_group from "Group" g
  where g."shopId" = p_shop_id
    and g.domain = case when v_customer then 'CUSTOMER'::"EntityDomain" else 'DISTRIBUTOR'::"EntityDomain" end
  order by case when g.name = case when v_customer then 'ALL CUSTOMERS' else 'ALL DISTRIBUTORS' end then 0 else 1 end
  limit 1;

  insert into "Account"(id,"shopId",code,"firstName","lastName","groupId","isCustomer",status,
    "openingBalance","retainerAvailable","creditAvailable","balance","updatedAt")
  values (gen_random_uuid()::text,p_shop_id,v_code,v_name,null,v_group,v_customer,1,0,0,0,0,now())
  returning id into v_id;
  return v_id;
exception when unique_violation then
  select a.id into v_id from "Account" a where a."shopId" = p_shop_id and a.code = v_code limit 1;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Invoice save: type 3 (manual) is amount-only, with markup % and discount %.
-- ---------------------------------------------------------------------------

create or replace function hb_invoice_save(
  p_shop_id text, p_id text, p_account_id text, p_invoice_type integer,
  p_invoice_date timestamp, p_memo text, p_client text, p_details jsonb,
  p_amount_paid numeric default 0, p_receipt_no text default null,
  p_use_credit boolean default false,
  p_amount numeric default 0, p_markup numeric default 0, p_discount_pct numeric default 0
)
returns jsonb language plpgsql as $$
declare
  v_id text := nullif(btrim(coalesce(p_id,'')),'');
  v_account_id text;
  v_type integer := coalesce(p_invoice_type,1);
  v_old_type integer;
  v_date timestamp := coalesce(p_invoice_date, now());
  v_number integer;
  v_line jsonb;
  v_ord integer := 0;
  v_count integer := 0;
  v_line_amount numeric; v_line_vat numeric; v_line_discount numeric;
  v_total numeric := 0; v_vat numeric := 0; v_discount numeric := 0; v_invoice_amount numeric;
  v_paid_before numeric; v_balance numeric; v_paid boolean;
  v_payment_id text;
  v_amount_paid numeric := round(greatest(coalesce(p_amount_paid,0),0),2);
  v_applied numeric := 0;
  v_old record;
  v_qty numeric; v_free numeric; v_units integer;
begin
  if v_type not in (1,2,3,4) then return jsonb_build_object('ok',false,'code','bad_type'); end if;
  select a.id into v_account_id from "Account" a where a.id=nullif(btrim(coalesce(p_account_id,'')),'') and a."shopId"=p_shop_id;
  if v_account_id is null then return jsonb_build_object('ok',false,'code','account_required'); end if;

  if v_type = 3 then
    if round(greatest(coalesce(p_amount,0),0),2) <= 0 then return jsonb_build_object('ok',false,'code','no_items'); end if;
  else
    if p_details is null or jsonb_typeof(p_details) <> 'array' or jsonb_array_length(p_details)=0 then return jsonb_build_object('ok',false,'code','no_items'); end if;
    for v_line in select value from jsonb_array_elements(p_details) loop
      if jsonb_typeof(v_line)='object' and nullif(btrim(coalesce(v_line->>'itemName','')),'') is not null then v_count := v_count + 1; end if;
    end loop;
    if v_count = 0 then return jsonb_build_object('ok',false,'code','no_items'); end if;
    v_count := 0;
  end if;

  if v_id is null then
    select (coalesce(max(case when i."invoiceNumber" > 0 then i."invoiceNumber" end),0)+1)::integer into v_number from "Invoice" i where i."shopId"=p_shop_id;
    insert into "Invoice"(id,"shopId","invoiceNumber","accountId","invoiceType","invoiceDate","client","memo","totalAmount","vatAmount","discountAmount","invoiceAmount","balance","paid","updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_number,v_account_id,v_type,v_date,nullif(btrim(coalesce(p_client,'')),''),nullif(btrim(coalesce(p_memo,'')),''),0,0,0,0,0,false,now())
    returning id into v_id;
  else
    select i."invoiceNumber", i."invoiceType" into v_number, v_old_type from "Invoice" i where i.id=v_id and i."shopId"=p_shop_id for update;
    if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;
    if coalesce(v_old_type,1) <> 3 then
      for v_old in select d."itemName", d.batch, d.qty, coalesce(d."totalUnits",0) as units from "InvoiceDetail" d where d."invoiceId"=v_id and d."shopId"=p_shop_id loop
        perform hb_item_stock_upsert(p_shop_id, v_old."itemName", null, v_old.batch, coalesce(v_old.qty,0), v_old.units, null, null);
      end loop;
    end if;
    delete from "InvoiceDetail" where "invoiceId"=v_id and "shopId"=p_shop_id;
    update "Invoice" set "accountId"=v_account_id,"invoiceType"=v_type,"invoiceDate"=v_date,"client"=nullif(btrim(coalesce(p_client,'')),''),"memo"=nullif(btrim(coalesce(p_memo,'')),''),"updatedAt"=now()
    where id=v_id and "shopId"=p_shop_id;
  end if;

  if v_type = 3 then
    -- Legacy manual invoices: amount, markup % and discount %, no line items.
    v_total := round(greatest(coalesce(p_amount,0),0),2);
    v_vat := round(v_total * greatest(coalesce(p_markup,0),0) / 100, 2);
    v_discount := round((v_total + v_vat) * least(greatest(coalesce(p_discount_pct,0),0),100) / 100, 2);
    v_invoice_amount := round(v_total + v_vat - v_discount, 2);
  else
    for v_line, v_ord in select value, ordinality from jsonb_array_elements(p_details) with ordinality loop
      if jsonb_typeof(v_line) <> 'object' or nullif(btrim(coalesce(v_line->>'itemName','')),'') is null then continue; end if;
      v_qty := coalesce(nullif(v_line->>'qty','')::numeric,0);
      v_free := coalesce(nullif(v_line->>'free','')::numeric,0);
      v_units := coalesce(nullif(btrim(coalesce(v_line->>'totalUnits','')),'')::integer,0);
      v_line_amount := round(v_qty * coalesce(nullif(v_line->>'rate','')::numeric,0),2);
      v_line_vat := round(v_line_amount * coalesce(nullif(v_line->>'vat','')::numeric,0)/100,2);
      v_line_discount := round((v_line_amount + v_line_vat) * coalesce(nullif(v_line->>'discount','')::numeric,0)/100,2);
      insert into "InvoiceDetail"(id,"shopId","invoiceId","itemName",pack,qty,"totalUnits",batch,mrp,"expDate",rate,discount,vat,amount,free,"hsnCode","sortOrder")
      values (gen_random_uuid()::text,p_shop_id,v_id,nullif(btrim(coalesce(v_line->>'itemName','')),''),nullif(btrim(coalesce(v_line->>'pack','')),''),v_qty,nullif(btrim(coalesce(v_line->>'totalUnits','')),'')::integer,nullif(btrim(coalesce(v_line->>'batch','')),''),nullif(v_line->>'mrp','')::numeric,nullif(v_line->>'expDate','')::timestamp,nullif(v_line->>'rate','')::numeric,nullif(v_line->>'discount','')::numeric,nullif(v_line->>'vat','')::numeric,v_line_amount,case when v_free=0 then null else v_free end,nullif(btrim(coalesce(v_line->>'hsnCode','')),''),(v_ord-1)::integer);
      perform hb_item_stock_reduce(p_shop_id, v_line->>'itemName', v_line->>'batch', v_qty, v_units);
      v_total := v_total + v_line_amount; v_vat := v_vat + v_line_vat; v_discount := v_discount + v_line_discount; v_count := v_count + 1;
    end loop;

    if v_count = 0 then return jsonb_build_object('ok',false,'code','no_items'); end if;
    v_total := round(v_total,2); v_vat := round(v_vat,2); v_discount := round(v_discount,2);
    v_invoice_amount := round(v_total + v_vat - v_discount, 2);
  end if;

  select coalesce(round(sum(pd."amountPaid"),2),0) into v_paid_before from "PaymentDetail" pd where pd."invoiceId"=v_id and pd."shopId"=p_shop_id;
  if v_amount_paid > greatest(v_invoice_amount - v_paid_before,0) + 0.005 then
    return jsonb_build_object('ok',false,'code','overpaid');
  end if;
  v_applied := round(least(v_amount_paid, greatest(v_invoice_amount - v_paid_before,0)),2);
  v_balance := round(v_invoice_amount - v_paid_before - v_applied,2);
  v_paid := v_balance <= 0 or v_type = 4;
  if v_paid then v_balance := 0; end if;

  if v_amount_paid > 0 then
    v_payment_id := gen_random_uuid()::text;
    insert into "Payment"(id,"shopId","payeeId",amount,"payMethod",retainer,"retainerAmount",memo,"paymentDate","receiptNo","updatedAt")
    values (v_payment_id,p_shop_id,v_account_id,v_amount_paid,1,false,0,nullif(btrim(coalesce(p_memo,'')),''),v_date,nullif(btrim(coalesce(p_receipt_no,'')),''),now());
    if v_applied > 0 then
      insert into "PaymentDetail"(id,"shopId","paymentId","invoiceId","invoiceNumber","amountPaid","invoiceBalance")
      values (gen_random_uuid()::text,p_shop_id,v_payment_id,v_id,v_number,v_applied,v_balance);
    end if;
  end if;

  update "Invoice" set "totalAmount"=v_total,"vatAmount"=v_vat,"discountAmount"=v_discount,"invoiceAmount"=v_invoice_amount,"balance"=v_balance,"paid"=v_paid,"updatedAt"=now()
  where id=v_id and "shopId"=p_shop_id;
  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true,'id',v_id,'invoice_number',v_number,'invoice_amount',v_invoice_amount,'balance',v_balance,'retainer',0,'credit_applied',0);
end;
$$;

-- ---------------------------------------------------------------------------
-- Bill save: type 3 (manual) is amount-only, with markup % and discount %.
-- ---------------------------------------------------------------------------

create or replace function hb_bill_save(
  p_shop_id     text,
  p_id          text,
  p_account_id  text,
  p_bill_number text,
  p_bill_type   integer,
  p_bill_date   timestamp,
  p_memo        text,
  p_client      text,
  p_details     jsonb,
  p_amount_paid numeric default 0,
  p_receipt_no  text default null,
  p_use_credit  boolean default false,
  p_amount      numeric default 0,
  p_markup      numeric default 0,
  p_discount_pct numeric default 0
)
returns jsonb language plpgsql as $$
declare
  v_id text := nullif(btrim(coalesce(p_id, '')), '');
  v_existing_id text;
  v_old_type integer;
  v_account_id text;
  v_number text := btrim(coalesce(p_bill_number, ''));
  v_bill_type integer := coalesce(p_bill_type, 1);
  v_bill_date timestamp := coalesce(p_bill_date, now());
  v_line jsonb;
  v_ord integer := 0;
  v_count integer := 0;
  v_qty numeric; v_free numeric; v_rate numeric; v_vat_pct numeric; v_disc_pct numeric;
  v_line_amount numeric; v_line_vat numeric; v_line_discount numeric;
  v_total numeric := 0; v_vat numeric := 0; v_discount numeric := 0; v_bill_amount numeric := 0;
  v_paid_before numeric := 0; v_due numeric := 0; v_balance numeric := 0; v_paid boolean := false;
  v_payment_id text;
  v_amount_paid numeric := greatest(coalesce(p_amount_paid, 0), 0);
  v_cash_applied numeric := 0;
  v_old record;
begin
  if v_number = '' then return jsonb_build_object('ok', false, 'code', 'number_required'); end if;
  if v_bill_type not in (1, 2, 3) then return jsonb_build_object('ok', false, 'code', 'bad_type'); end if;

  select a.id into v_account_id
  from "Account" a
  where a.id = nullif(btrim(coalesce(p_account_id, '')), '') and a."shopId" = p_shop_id;
  if v_account_id is null then return jsonb_build_object('ok', false, 'code', 'account_required'); end if;

  if v_bill_type = 3 then
    if round(greatest(coalesce(p_amount,0),0),2) <= 0 then return jsonb_build_object('ok', false, 'code', 'no_items'); end if;
  else
    if p_details is null or jsonb_typeof(p_details) <> 'array' or jsonb_array_length(p_details) = 0 then
      return jsonb_build_object('ok', false, 'code', 'no_items');
    end if;
  end if;

  select b.id into v_existing_id
  from "Bill" b where b."shopId" = p_shop_id and b."billNumber" = v_number and (v_id is null or b.id <> v_id)
  limit 1;
  if v_existing_id is not null then return jsonb_build_object('ok', false, 'code', 'duplicate_number'); end if;

  if v_id is not null then
    select b."billType" into v_old_type from "Bill" b where b.id=v_id and b."shopId"=p_shop_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
    if exists (select 1 from "BillPaymentDetail" d where d."billId"=v_id and d."shopId"=p_shop_id) then
      return jsonb_build_object('ok', false, 'code', 'has_payments');
    end if;
    if coalesce(v_old_type, 1) <> 3 then
      for v_old in
        select d."itemName", d.batch, d.qty, coalesce(d."totalUnits",0) as units
        from "BillDetail" d where d."billId"=v_id and d."shopId"=p_shop_id
      loop
        perform hb_item_stock_reduce(p_shop_id, v_old."itemName", v_old.batch, coalesce(v_old.qty,0), v_old.units);
      end loop;
    end if;
    delete from "BillPaymentDetail" where "billId"=v_id and "shopId"=p_shop_id;
    delete from "BillPayment" p where p."shopId"=p_shop_id and p."payeeId"=v_account_id
      and not exists (select 1 from "BillPaymentDetail" d where d."billPaymentId"=p.id);
    delete from "BillDetail" where "billId"=v_id and "shopId"=p_shop_id;
    update "Bill" set "accountId"=v_account_id,"billNumber"=v_number,"billType"=v_bill_type,"billDate"=v_bill_date,"memo"=nullif(btrim(coalesce(p_memo,'')) ,''),"client"=nullif(btrim(coalesce(p_client,'')) ,''),"updatedAt"=now()
    where id=v_id and "shopId"=p_shop_id;
  else
    v_id := gen_random_uuid()::text;
    insert into "Bill"(id,"shopId","billNumber","accountId","billType","billDate","client","memo","totalAmount","vatAmount","discountAmount","billAmount","balance","paid","updatedAt")
    values (v_id,p_shop_id,v_number,v_account_id,v_bill_type,v_bill_date,nullif(btrim(coalesce(p_client,'')) ,''),nullif(btrim(coalesce(p_memo,'')) ,''),0,0,0,0,0,false,now());
  end if;

  if v_bill_type = 3 then
    v_total := round(greatest(coalesce(p_amount,0),0),2);
    v_vat := round(v_total * greatest(coalesce(p_markup,0),0) / 100, 2);
    v_discount := round((v_total + v_vat) * least(greatest(coalesce(p_discount_pct,0),0),100) / 100, 2);
    v_bill_amount := round(v_total + v_vat - v_discount, 2);
  else
    for v_line, v_ord in select value, ordinality from jsonb_array_elements(p_details) with ordinality loop
      if jsonb_typeof(v_line) <> 'object' then continue; end if;
      if nullif(btrim(coalesce(v_line->>'itemName','')), '') is null then continue; end if;
      v_qty := coalesce(nullif(v_line->>'qty','')::numeric,0);
      v_free := coalesce(nullif(v_line->>'free','')::numeric,0);
      v_rate := coalesce(nullif(v_line->>'rate','')::numeric,0);
      v_vat_pct := coalesce(nullif(v_line->>'vat','')::numeric,0);
      v_disc_pct := coalesce(nullif(v_line->>'discount','')::numeric,0);
      v_line_amount := round(v_qty * v_rate, 2);
      v_line_vat := round(v_line_amount * v_vat_pct / 100, 2);
      v_line_discount := round((v_line_amount + v_line_vat) * v_disc_pct / 100, 2);
      insert into "BillDetail"(id,"shopId","billId","itemName",pack,qty,"totalUnits",batch,mrp,"expDate",rate,discount,vat,amount,free,"hsnCode","sortOrder")
      values (gen_random_uuid()::text,p_shop_id,v_id,nullif(btrim(coalesce(v_line->>'itemName','')),''),nullif(btrim(coalesce(v_line->>'pack','')),''),v_qty,nullif(btrim(coalesce(v_line->>'totalUnits','')),'')::integer,nullif(btrim(coalesce(v_line->>'batch','')),''),nullif(v_line->>'mrp','')::numeric,nullif(v_line->>'expDate','')::timestamp,v_rate,v_disc_pct,v_vat_pct,v_line_amount,case when v_free=0 then null else v_free end,nullif(btrim(coalesce(v_line->>'hsnCode','')),''),(v_ord-1)::integer);
      perform hb_item_stock_upsert(p_shop_id, v_line->>'itemName', v_line->>'pack', v_line->>'batch', v_qty+v_free, coalesce(nullif(btrim(coalesce(v_line->>'totalUnits','')),'')::integer,0), nullif(v_line->>'mrp','')::numeric, nullif(v_line->>'expDate','')::timestamp);
      v_total := v_total + v_line_amount; v_vat := v_vat + v_line_vat; v_discount := v_discount + v_line_discount; v_count := v_count + 1;
    end loop;

    if v_count = 0 then return jsonb_build_object('ok', false, 'code', 'no_items'); end if;
    v_total := round(v_total,2); v_vat := round(v_vat,2); v_discount := round(v_discount,2);
    v_bill_amount := round(v_total + v_vat - v_discount, 2);
  end if;

  select coalesce(sum(d."amountPaid"),0) into v_paid_before from "BillPaymentDetail" d where d."billId"=v_id and d."shopId"=p_shop_id;
  v_due := greatest(round(v_bill_amount - v_paid_before, 2), 0);
  if v_amount_paid > v_due + 0.005 then return jsonb_build_object('ok', false, 'code', 'overpaid'); end if;
  v_cash_applied := round(least(v_amount_paid, v_due), 2);
  v_balance := round(v_bill_amount - v_paid_before - v_cash_applied, 2);
  v_paid := v_balance <= 0;
  if v_paid then v_balance := 0; end if;

  if v_amount_paid > 0 then
    v_payment_id := gen_random_uuid()::text;
    insert into "BillPayment"(id,"shopId","payeeId",amount,"payMethod",credit,"creditAmount",memo,"paymentDate","receiptNo","updatedAt")
    values (v_payment_id,p_shop_id,v_account_id,v_amount_paid,1,false,0,nullif(btrim(coalesce(p_memo,'')) ,''),v_bill_date,nullif(btrim(coalesce(p_receipt_no,'')) ,''),now());
    if v_cash_applied > 0 then
      insert into "BillPaymentDetail"(id,"shopId","billPaymentId","billId","billNumber","amountPaid","billBalance")
      values (gen_random_uuid()::text,p_shop_id,v_payment_id,v_id,v_number,v_cash_applied,v_balance);
    end if;
  end if;

  update "Bill" set "totalAmount"=round(v_total,2),"vatAmount"=round(v_vat,2),"discountAmount"=round(v_discount,2),"billAmount"=v_bill_amount,"balance"=v_balance,"paid"=v_paid,"updatedAt"=now() where id=v_id and "shopId"=p_shop_id;
  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok', true, 'id', v_id, 'bill_number', v_number, 'bill_amount', v_bill_amount, 'balance', v_balance, 'credit', 0, 'credit_applied', 0);
end;
$$;

-- ---------------------------------------------------------------------------
-- Items an account has already bought (customer) or sold to (distributor)
-- ---------------------------------------------------------------------------

create or replace function hb_account_item_history(p_shop_id text)
returns table(account_id text, item_name text)
language sql stable as $$
  select i."accountId" as account_id, d."itemName" as item_name
  from "InvoiceDetail" d
  join "Invoice" i on i.id = d."invoiceId" and i."shopId" = d."shopId"
  join "Account" a on a.id = i."accountId" and a."shopId" = i."shopId"
  where d."shopId" = p_shop_id and a."isCustomer"
    and nullif(btrim(coalesce(d."itemName", '')), '') is not null
  union
  select b."accountId", bd."itemName"
  from "BillDetail" bd
  join "Bill" b on b.id = bd."billId" and b."shopId" = bd."shopId"
  join "Account" a on a.id = b."accountId" and a."shopId" = b."shopId"
  where bd."shopId" = p_shop_id and not a."isCustomer"
    and nullif(btrim(coalesce(bd."itemName", '')), '') is not null
  order by 1, 2;
$$;

-- ---------------------------------------------------------------------------
-- Quick credit note contacts (legacy QuickCustomerNote / QuickDistributorNote)
-- ---------------------------------------------------------------------------

create or replace function hb_quick_customer_note_save(
  p_shop_id text, p_note_number integer, p_name text, p_address text, p_phone text
) returns jsonb language plpgsql as $$
declare
  v_id text;
begin
  if p_note_number is null then return jsonb_build_object('ok', false, 'code', 'number_required'); end if;
  select q.id into v_id from "QuickCustomerNote" q where q."shopId" = p_shop_id and q."noteNumber" = p_note_number limit 1;
  if v_id is null then
    insert into "QuickCustomerNote"(id,"shopId","noteNumber","customerName",address,phone,"updatedAt")
    values (gen_random_uuid()::text,p_shop_id,p_note_number,nullif(btrim(coalesce(p_name,'')),''),nullif(btrim(coalesce(p_address,'')),''),nullif(btrim(coalesce(p_phone,'')),''),now());
  else
    update "QuickCustomerNote" set "customerName"=nullif(btrim(coalesce(p_name,'')),''),address=nullif(btrim(coalesce(p_address,'')),''),phone=nullif(btrim(coalesce(p_phone,'')),''),"updatedAt"=now() where id=v_id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function hb_quick_customer_note_get(p_shop_id text, p_note_number integer)
returns table(name text, address text, phone text)
language sql stable as $$
  select q."customerName", q.address, q.phone from "QuickCustomerNote" q
  where q."shopId" = p_shop_id and q."noteNumber" = p_note_number limit 1;
$$;

create or replace function hb_quick_distributor_note_save(
  p_shop_id text, p_note_number text, p_name text, p_address text, p_phone text
) returns jsonb language plpgsql as $$
declare
  v_number text := nullif(btrim(coalesce(p_note_number,'')),'');
  v_id text;
begin
  if v_number is null then return jsonb_build_object('ok', false, 'code', 'number_required'); end if;
  select q.id into v_id from "QuickDistributorNote" q where q."shopId" = p_shop_id and q."noteNumber" = v_number limit 1;
  if v_id is null then
    insert into "QuickDistributorNote"(id,"shopId","noteNumber","distributorName",address,phone,"updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_number,nullif(btrim(coalesce(p_name,'')),''),nullif(btrim(coalesce(p_address,'')),''),nullif(btrim(coalesce(p_phone,'')),''),now());
  else
    update "QuickDistributorNote" set "distributorName"=nullif(btrim(coalesce(p_name,'')),''),address=nullif(btrim(coalesce(p_address,'')),''),phone=nullif(btrim(coalesce(p_phone,'')),''),"updatedAt"=now() where id=v_id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function hb_quick_distributor_note_get(p_shop_id text, p_note_number text)
returns table(name text, address text, phone text)
language sql stable as $$
  select q."distributorName", q.address, q.phone from "QuickDistributorNote" q
  where q."shopId" = p_shop_id and q."noteNumber" = btrim(coalesce(p_note_number,'')) limit 1;
$$;

-- ---------------------------------------------------------------------------
-- Accounts: list, counts and detail carry the full address, and hide the
-- synthetic quick accounts from the master.
-- ---------------------------------------------------------------------------

create or replace function hb_accounts_list(p_shop_id text, p_kind text default 'all', p_search text default '')
returns table(
  id text, code text, salutation text, first_name text, middle_name text, last_name text,
  parent text, group_id text, group_name text, is_customer boolean, status integer,
  website text, memo text, updated_at timestamp, phone text, mobile text, email text,
  opening_balance numeric, retainer_available numeric, credit_available numeric, balance numeric,
  address1 text, address2 text, city text, state text, country text, zip text, longitude numeric, latitude numeric
)
language sql stable as $$
  select
    a.id, a.code, a.salutation, a."firstName", a."middleName", a."lastName",
    a.parent, a."groupId", g.name, a."isCustomer", a.status, a.website, a.memo,
    a."updatedAt", c.phone, c.mobile, c.email,
    a."openingBalance", a."retainerAvailable", a."creditAvailable", a.balance,
    ad.address1, ad.address2, ad.city, ad.state, ad.country, ad.zip, ad.longitude, ad.latitude
  from "Account" a
  left join "Group" g on g.id = a."groupId"
  left join lateral (
    select ad.id, ad.address1, ad.address2, ad.city, ad.state, ad.country, ad.zip, ad.longitude, ad.latitude
    from "Address" ad
    where ad."shopId" = a."shopId" and ad."entityId" = a.id
    order by ad."sortOrder" asc, ad.id asc limit 1
  ) ad on true
  left join lateral (
    select cc.phone, cc.mobile, cc.email
    from "ContactCommunication" cc
    where cc."shopId" = a."shopId" and cc."addressId" = ad.id
    order by cc.id asc limit 1
  ) c on true
  where a."shopId" = p_shop_id
    and a.code not in ('QUICK-INV', 'QUICK-BILL')
    and (
      coalesce(p_kind, 'all') = 'all'
      or (p_kind = 'customer' and a."isCustomer")
      or (p_kind = 'distributor' and not a."isCustomer")
    )
    and (
      coalesce(p_search, '') = ''
      or a.code ilike '%' || p_search || '%'
      or coalesce(a."firstName", '') ilike '%' || p_search || '%'
      or coalesce(a."lastName", '') ilike '%' || p_search || '%'
      or coalesce(a.parent, '') ilike '%' || p_search || '%'
      or coalesce(g.name, '') ilike '%' || p_search || '%'
    )
  order by a."isCustomer" desc, a.code asc;
$$;

create or replace function hb_accounts_counts(p_shop_id text)
returns table (customers integer, distributors integer)
language sql stable as $$
  select
    count(*) filter (where a."isCustomer")::integer,
    count(*) filter (where not a."isCustomer")::integer
  from "Account" a
  where a."shopId" = p_shop_id and a.code not in ('QUICK-INV', 'QUICK-BILL');
$$;

create or replace function hb_account_get(p_shop_id text, p_id text)
returns table(
  id text, code text, salutation text, first_name text, middle_name text, last_name text,
  parent text, group_id text, group_name text, is_customer boolean, status integer,
  website text, memo text, updated_at timestamp, phone text, mobile text, email text,
  opening_balance numeric, address1 text, address2 text, city text, state text, country text, zip text,
  longitude numeric, latitude numeric,
  license_number text, gst_tin_number text, cst_number text, credit_days integer, opening_date timestamp
) language sql stable as $$
  select
    a.id, a.code, a.salutation, a."firstName", a."middleName", a."lastName",
    a.parent, a."groupId", g.name, a."isCustomer", a.status, a.website, a.memo,
    a."updatedAt", c.phone, c.mobile, c.email,
    a."openingBalance",
    ad.address1, ad.address2, ad.city, ad.state, ad.country, ad.zip, ad.longitude, ad.latitude,
    a."licenseNumber", a."gstTinNumber", a."cstNumber", a."creditDays", a."openingDate"
  from "Account" a
  left join "Group" g on g.id = a."groupId"
  left join lateral (
    select ad.address1, ad.address2, ad.city, ad.state, ad.country, ad.zip, ad.longitude, ad.latitude, ad.id
    from "Address" ad
    where ad."shopId" = a."shopId" and ad."entityId" = a.id
    order by ad."sortOrder" asc, ad.id asc limit 1
  ) ad on true
  left join lateral (
    select cc.phone, cc.mobile, cc.email
    from "ContactCommunication" cc
    where cc."shopId" = a."shopId" and cc."addressId" = ad.id
    order by cc.id asc limit 1
  ) c on true
  where a."shopId" = p_shop_id and a.id = p_id;
$$;

-- Remaining address columns on the account's primary address row.
create or replace function hb_account_address_save(
  p_shop_id text, p_account_id text, p_address2 text, p_country text,
  p_longitude numeric, p_latitude numeric
) returns jsonb language plpgsql as $$
declare
  v_address_id text;
  v_entity_type integer;
begin
  select case when a."isCustomer" then 1 else 2 end into v_entity_type
  from "Account" a where a.id = p_account_id and a."shopId" = p_shop_id;
  if v_entity_type is null then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;

  select ad.id into v_address_id from "Address" ad
  where ad."shopId" = p_shop_id and ad."entityId" = p_account_id
  order by ad."sortOrder" asc, ad.id asc limit 1;

  if v_address_id is null then
    insert into "Address"(id,"shopId","entityId","entityType",address2,country,longitude,latitude,"updatedAt")
    values (gen_random_uuid()::text,p_shop_id,p_account_id,v_entity_type,
      nullif(btrim(coalesce(p_address2,'')),''),nullif(btrim(coalesce(p_country,'')),''),
      p_longitude,p_latitude,now());
  else
    update "Address" set
      address2 = nullif(btrim(coalesce(p_address2,'')),''),
      country = nullif(btrim(coalesce(p_country,'')),''),
      longitude = p_longitude,
      latitude = p_latitude,
      "updatedAt" = now()
    where id = v_address_id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;
