-- Legacy receive-item parity: Manual bills/invoices must NOT touch store stock.
-- (HissaabBook BillDetail/InvoiceDetail set IsManual=true and skip ItemsAvailable;
--  delete handlers also skip restoration for manual documents.)
-- Also consult the *old* document type on edit so switching type reverses the
-- right stock (e.g. manual -> normal should not subtract stock that was never added).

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
  p_receipt_no  text default null
)
returns jsonb
language plpgsql
as $$
declare
  v_id           text := nullif(btrim(coalesce(p_id, '')), '');
  v_existing_id  text;
  v_old_type     integer;
  v_account_id   text;
  v_account_name text;
  v_number       text := btrim(coalesce(p_bill_number, ''));
  v_bill_type    integer := coalesce(p_bill_type, 1);
  v_bill_date    timestamp := coalesce(p_bill_date, now());
  v_line         jsonb;
  v_ord          integer := 0;
  v_count        integer := 0;
  v_qty          numeric;
  v_free         numeric;
  v_rate         numeric;
  v_vat_pct      numeric;
  v_disc_pct     numeric;
  v_line_amount  numeric;
  v_line_vat     numeric;
  v_line_discount numeric;
  v_total        numeric := 0;
  v_vat          numeric := 0;
  v_discount     numeric := 0;
  v_bill_amount  numeric := 0;
  v_paid_before  numeric := 0;
  v_balance      numeric := 0;
  v_paid         boolean := false;
  v_payment_id   text;
  v_amount_paid  numeric := greatest(coalesce(p_amount_paid, 0), 0);
  v_old record;
begin
  if v_number = '' then
    return jsonb_build_object('ok', false, 'code', 'number_required');
  end if;

  if v_bill_type not in (1, 2, 3) then
    return jsonb_build_object('ok', false, 'code', 'bad_type');
  end if;

  select a.id,
         nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), '')
  into v_account_id, v_account_name
  from "Account" a
  where a.id = nullif(btrim(coalesce(p_account_id, '')), '')
    and a."shopId" = p_shop_id;

  if v_account_id is null then
    return jsonb_build_object('ok', false, 'code', 'account_required');
  end if;

  select b.id into v_existing_id
  from "Bill" b
  where b."shopId" = p_shop_id
    and b."billNumber" = v_number
    and (v_id is null or b.id <> v_id)
  limit 1;

  if v_existing_id is not null then
    return jsonb_build_object('ok', false, 'code', 'duplicate_number');
  end if;

  if p_details is null or jsonb_typeof(p_details) <> 'array' or jsonb_array_length(p_details) = 0 then
    return jsonb_build_object('ok', false, 'code', 'no_items');
  end if;

  -- Validation pass: ensure at least one valid line before mutating anything.
  for v_line in select value from jsonb_array_elements(p_details)
  loop
    if jsonb_typeof(v_line) = 'object'
       and nullif(btrim(coalesce(v_line ->> 'itemName', '')), '') is not null then
      v_count := v_count + 1;
    end if;
  end loop;
  if v_count = 0 then
    return jsonb_build_object('ok', false, 'code', 'no_items');
  end if;
  v_count := 0;

  if v_id is not null then
    select b.id, b."billType" into v_existing_id, v_old_type
    from "Bill" b
    where b.id = v_id and b."shopId" = p_shop_id;
    if v_existing_id is null then
      return jsonb_build_object('ok', false, 'code', 'not_found');
    end if;
  end if;

  if v_id is null then
    v_id := gen_random_uuid()::text;
    insert into "Bill"
      (id, "shopId", "billNumber", "accountId", "billType", "billDate",
       "client", "memo", "totalAmount", "vatAmount", "discountAmount",
       "billAmount", balance, paid, "updatedAt")
    values
      (v_id, p_shop_id, v_number, v_account_id, v_bill_type, v_bill_date,
       case when v_bill_type = 2 then nullif(btrim(coalesce(p_client, '')), '') else v_account_name end,
       nullif(btrim(coalesce(p_memo, '')), ''), 0, 0, 0, 0, 0, false, now());
  else
    -- Reverse old stock before replacing lines (manual bills never added stock).
    if coalesce(v_old_type, 1) <> 3 then
      for v_old in
        select bd."itemName", bd.batch, bd.qty, coalesce(bd."totalUnits",0) as units
        from "BillDetail" bd where bd."billId" = v_id and bd."shopId" = p_shop_id
      loop
        perform hb_item_stock_reduce(p_shop_id, v_old."itemName", v_old.batch, v_old.qty, v_old.units);
      end loop;
    end if;

    delete from "BillDetail" where "billId" = v_id and "shopId" = p_shop_id;

    update "Bill" set
      "billNumber" = v_number,
      "accountId"  = v_account_id,
      "billType"   = v_bill_type,
      "billDate"   = v_bill_date,
      "client"     = case when v_bill_type = 2 then nullif(btrim(coalesce(p_client, '')), '') else v_account_name end,
      memo         = nullif(btrim(coalesce(p_memo, '')), ''),
      "updatedAt"  = now()
    where id = v_id and "shopId" = p_shop_id;
  end if;

  for v_line in
    select value from jsonb_array_elements(p_details)
  loop
    v_ord := v_ord + 1;

    if jsonb_typeof(v_line) <> 'object' then
      continue;
    end if;

    if nullif(btrim(coalesce(v_line ->> 'itemName', '')), '') is null then
      continue;
    end if;

    v_qty := greatest(coalesce(nullif(v_line ->> 'qty', '')::numeric, 0), 0);
    v_free := greatest(coalesce(nullif(v_line ->> 'free', '')::numeric, 0), 0);
    if v_free > v_qty then v_free := v_qty; end if;
    v_rate := greatest(coalesce(nullif(v_line ->> 'rate', '')::numeric, 0), 0);
    v_vat_pct := greatest(coalesce(nullif(v_line ->> 'vat', '')::numeric, 0), 0);
    v_disc_pct := least(greatest(coalesce(nullif(v_line ->> 'discount', '')::numeric, 0), 0), 100);

    v_line_amount := round((v_qty - v_free) * v_rate, 2);
    v_line_vat := round(v_line_amount * v_vat_pct / 100.0, 2);
    v_line_discount := round((v_line_amount + v_line_vat) * v_disc_pct / 100.0, 2);

    insert into "BillDetail"
      (id, "shopId", "billId", "itemName", pack, qty, "totalUnits",
       batch, mrp, "expDate", rate, discount, vat, amount, free, "hsnCode", "sortOrder")
    values
      (gen_random_uuid()::text, p_shop_id, v_id,
       nullif(btrim(coalesce(v_line ->> 'itemName', '')), ''),
       nullif(btrim(coalesce(v_line ->> 'pack', '')), ''),
       v_qty,
       nullif(btrim(coalesce(v_line ->> 'totalUnits', '')), '')::integer,
       nullif(btrim(coalesce(v_line ->> 'batch', '')), ''),
       nullif(v_line ->> 'mrp', '')::numeric,
       nullif(v_line ->> 'expDate', '')::timestamp,
       v_rate, v_disc_pct, v_vat_pct, v_line_amount,
       case when v_free = 0 then null else v_free::int end,
       nullif(btrim(coalesce(v_line ->> 'hsnCode', '')), ''),
       (v_ord - 1)::integer);

    -- Manual bills do not update store stock.
    if v_bill_type <> 3 then
      perform hb_item_stock_upsert(
        p_shop_id,
        v_line ->> 'itemName',
        v_line ->> 'pack',
        v_line ->> 'batch',
        v_qty,
        coalesce(nullif(btrim(coalesce(v_line ->> 'totalUnits', '')), '')::integer, 0),
        nullif(v_line ->> 'mrp', '')::numeric,
        nullif(v_line ->> 'expDate', '')::timestamp
      );
    end if;

    v_total := v_total + v_line_amount;
    v_vat := v_vat + v_line_vat;
    v_discount := v_discount + v_line_discount;
    v_count := v_count + 1;
  end loop;

  v_total := round(v_total, 2);
  v_vat := round(v_vat, 2);
  v_discount := round(v_discount, 2);
  v_bill_amount := round(v_total + v_vat - v_discount, 2);

  select coalesce(round(sum(bpd."amountPaid"), 2), 0)
  into v_paid_before
  from "BillPaymentDetail" bpd
  where bpd."billId" = v_id and bpd."shopId" = p_shop_id;

  if v_amount_paid > 0 then
    v_payment_id := gen_random_uuid()::text;
    insert into "BillPayment"
      (id, "shopId", "payeeId", amount, "payMethod", credit, "creditAmount", memo, "paymentDate", "receiptNo", "updatedAt")
    values
      (v_payment_id, p_shop_id, v_account_id, v_amount_paid, 1, false, 0,
       nullif(btrim(coalesce(p_memo, '')), ''), v_bill_date,
       nullif(btrim(coalesce(p_receipt_no, '')), ''), now());

    insert into "BillPaymentDetail"
      (id, "shopId", "billPaymentId", "billId", "billNumber", "amountPaid", "billBalance")
    values
      (gen_random_uuid()::text, p_shop_id, v_payment_id, v_id, v_number, v_amount_paid, 0);

    v_paid_before := v_paid_before + v_amount_paid;
  end if;

  v_balance := round(v_bill_amount - v_paid_before, 2);
  v_paid := v_balance <= 0;
  if v_paid then v_balance := 0; end if;

  update "Bill" set
    "totalAmount"    = v_total,
    "vatAmount"      = v_vat,
    "discountAmount" = v_discount,
    "billAmount"     = v_bill_amount,
    balance          = v_balance,
    paid             = v_paid,
    "updatedAt"      = now()
  where id = v_id and "shopId" = p_shop_id;

  update "BillPaymentDetail" set "billBalance" = v_balance
  where "billId" = v_id and "shopId" = p_shop_id;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);

  return jsonb_build_object('ok', true, 'id', v_id, 'bill_number', v_number, 'bill_amount', v_bill_amount, 'balance', v_balance);
end;
$$;

create or replace function hb_bill_delete(p_shop_id text, p_id text)
returns jsonb
language plpgsql
as $$
declare
  v_account_id text;
  v_bill_type  integer;
  v_old record;
begin
  select b."accountId", b."billType" into v_account_id, v_bill_type
  from "Bill" b
  where b.id = p_id and b."shopId" = p_shop_id;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  if coalesce(v_bill_type, 1) <> 3 then
    for v_old in
      select bd."itemName", bd.batch, bd.qty, coalesce(bd."totalUnits",0) as units
      from "BillDetail" bd where bd."billId" = p_id and bd."shopId" = p_shop_id
    loop
      perform hb_item_stock_reduce(p_shop_id, v_old."itemName", v_old.batch, v_old.qty, v_old.units);
    end loop;
  end if;

  delete from "BillPaymentDetail" where "billId" = p_id and "shopId" = p_shop_id;

  delete from "BillPayment" bp
  where bp."shopId" = p_shop_id
    and bp."payeeId" = v_account_id
    and not exists (
      select 1 from "BillPaymentDetail" bpd where bpd."billPaymentId" = bp.id
    );

  delete from "Bill" where id = p_id and "shopId" = p_shop_id;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function hb_invoice_save(
  p_shop_id text, p_id text, p_account_id text, p_invoice_type integer,
  p_invoice_date timestamp, p_memo text, p_client text, p_details jsonb,
  p_amount_paid numeric default 0, p_receipt_no text default null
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
  v_line_amount numeric;
  v_line_vat numeric;
  v_line_discount numeric;
  v_total numeric := 0;
  v_vat numeric := 0;
  v_discount numeric := 0;
  v_invoice_amount numeric;
  v_paid_before numeric;
  v_balance numeric;
  v_paid boolean;
  v_payment_id text;
  v_amount_paid numeric := round(greatest(coalesce(p_amount_paid,0),0),2);
  v_applied numeric := 0;
  v_unused numeric := 0;
  v_old record;
  v_qty numeric;
  v_free numeric;
  v_units integer;
begin
  if v_type not in (1,2,3,4) then return jsonb_build_object('ok',false,'code','bad_type'); end if;
  select a.id into v_account_id from "Account" a where a.id=nullif(btrim(coalesce(p_account_id,'')),'') and a."shopId"=p_shop_id;
  if v_account_id is null then return jsonb_build_object('ok',false,'code','account_required'); end if;
  if p_details is null or jsonb_typeof(p_details) <> 'array' or jsonb_array_length(p_details)=0 then
    return jsonb_build_object('ok',false,'code','no_items');
  end if;
  for v_line in select value from jsonb_array_elements(p_details) loop
    if jsonb_typeof(v_line)='object' and nullif(btrim(coalesce(v_line->>'itemName','')),'') is not null then v_count := v_count + 1; end if;
  end loop;
  if v_count = 0 then return jsonb_build_object('ok',false,'code','no_items'); end if;
  v_count := 0;

  if v_id is null then
    select (coalesce(max(case when i."invoiceNumber" > 0 then i."invoiceNumber" end),0)+1)::integer into v_number from "Invoice" i where i."shopId"=p_shop_id;
    insert into "Invoice"(id,"shopId","invoiceNumber","accountId","invoiceType","invoiceDate","client","memo","totalAmount","vatAmount","discountAmount","invoiceAmount","balance","paid","updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_number,v_account_id,v_type,v_date,nullif(btrim(coalesce(p_client,'')),''),nullif(btrim(coalesce(p_memo,'')),''),0,0,0,0,0,false,now())
    returning id into v_id;
  else
    select i."invoiceNumber", i."invoiceType" into v_number, v_old_type from "Invoice" i where i.id=v_id and i."shopId"=p_shop_id for update;
    if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;
    -- restore stock from old details before replacing (manual invoices never deducted)
    if coalesce(v_old_type,1) <> 3 then
      for v_old in
        select d."itemName", d.batch, d.qty, coalesce(d."totalUnits",0) as units
        from "InvoiceDetail" d where d."invoiceId"=v_id and d."shopId"=p_shop_id
      loop
        perform hb_item_stock_upsert(p_shop_id, v_old."itemName", null, v_old.batch, coalesce(v_old.qty,0), v_old.units, null, null);
      end loop;
    end if;
    delete from "InvoiceDetail" where "invoiceId"=v_id and "shopId"=p_shop_id;
    update "Invoice" set "accountId"=v_account_id,"invoiceType"=v_type,"invoiceDate"=v_date,"client"=nullif(btrim(coalesce(p_client,'')),''),"memo"=nullif(btrim(coalesce(p_memo,'')),''),"updatedAt"=now()
    where id=v_id and "shopId"=p_shop_id;
  end if;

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
    -- sales decrement stock by sold qty (legacy reduced QTY/Units); free doesn't add stock here.
    -- Manual invoices do not touch store stock.
    if v_type <> 3 then
      perform hb_item_stock_reduce(p_shop_id, v_line->>'itemName', v_line->>'batch', v_qty, v_units);
    end if;
    v_total := v_total + v_line_amount; v_vat := v_vat + v_line_vat; v_discount := v_discount + v_line_discount; v_count := v_count + 1;
  end loop;

  if v_count = 0 then return jsonb_build_object('ok',false,'code','no_items'); end if;
  v_total := round(v_total,2); v_vat := round(v_vat,2); v_discount := round(v_discount,2);
  v_invoice_amount := round(v_total + v_vat - v_discount, 2);
  select coalesce(round(sum(pd."amountPaid"),2),0) into v_paid_before from "PaymentDetail" pd where pd."invoiceId"=v_id and pd."shopId"=p_shop_id;

  v_applied := least(v_amount_paid, greatest(v_invoice_amount - v_paid_before,0));
  v_unused := round(v_amount_paid - v_applied,2);
  v_balance := round(v_invoice_amount - v_paid_before - v_applied,2);
  v_paid := v_balance <= 0 or v_type = 4;
  if v_paid then v_balance := 0; end if;

  if v_amount_paid > 0 then
    v_payment_id := gen_random_uuid()::text;
    insert into "Payment"(id,"shopId","payeeId",amount,"payMethod",retainer,"retainerAmount",memo,"paymentDate","receiptNo","updatedAt")
    values (v_payment_id,p_shop_id,v_account_id,v_amount_paid,1,v_unused>0,v_unused,nullif(btrim(coalesce(p_memo,'')),''),v_date,nullif(btrim(coalesce(p_receipt_no,'')),''),now());
    if v_applied > 0 then
      insert into "PaymentDetail"(id,"shopId","paymentId","invoiceId","invoiceNumber","amountPaid","invoiceBalance")
      values (gen_random_uuid()::text,p_shop_id,v_payment_id,v_id,v_number,v_applied,v_balance);
    end if;
    if v_unused > 0 then
      update "Account" set "retainerAvailable"="retainerAvailable"+v_unused, "updatedAt"=now() where id=v_account_id and "shopId"=p_shop_id;
    end if;
  end if;

  update "Invoice" set "totalAmount"=v_total,"vatAmount"=v_vat,"discountAmount"=v_discount,"invoiceAmount"=v_invoice_amount,"balance"=v_balance,"paid"=v_paid,"updatedAt"=now()
  where id=v_id and "shopId"=p_shop_id;
  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true,'id',v_id,'invoice_number',v_number,'invoice_amount',v_invoice_amount,'balance',v_balance,'retainer',v_unused);
end;
$$;

create or replace function hb_invoice_delete(p_shop_id text, p_id text)
returns jsonb
language plpgsql
as $$
declare
  v_account_id text;
  v_invoice_type integer;
  v_pay record;
  v_old record;
begin
  select i."accountId", i."invoiceType" into v_account_id, v_invoice_type
  from "Invoice" i where i.id=p_id and i."shopId"=p_shop_id for update;
  if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;

  if coalesce(v_invoice_type,1) <> 3 then
    for v_old in
      select d."itemName", d.batch, d.qty, coalesce(d."totalUnits",0) as units
      from "InvoiceDetail" d where d."invoiceId"=p_id and d."shopId"=p_shop_id
    loop
      perform hb_item_stock_upsert(p_shop_id, v_old."itemName", null, v_old.batch, coalesce(v_old.qty,0), v_old.units, null, null);
    end loop;
  end if;

  for v_pay in
    select pd."paymentId" as payment_id, round(sum(pd."amountPaid"),2) as amt
    from "PaymentDetail" pd where pd."invoiceId"=p_id and pd."shopId"=p_shop_id
    group by pd."paymentId"
  loop
    update "Payment" set "retainerAmount"=round(coalesce("retainerAmount",0)+v_pay.amt,2), retainer=true, "updatedAt"=now()
    where id=v_pay.payment_id and "shopId"=p_shop_id;
    update "Account" set "retainerAvailable"=round(coalesce("retainerAvailable",0)+v_pay.amt,2), "updatedAt"=now()
    where id=v_account_id and "shopId"=p_shop_id;
  end loop;

  delete from "PaymentDetail" where "invoiceId"=p_id and "shopId"=p_shop_id;
  delete from "Payment" p where p."shopId"=p_shop_id and p."payeeId"=v_account_id and coalesce(p."retainerAmount",0)<=0
    and not exists (select 1 from "PaymentDetail" pd where pd."paymentId"=p.id);
  delete from "Invoice" where id=p_id and "shopId"=p_shop_id;
  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true);
end;
$$;
