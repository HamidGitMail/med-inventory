-- Batch uppercase, bill batch required, bill edit guard, date formats, account history.

-- ============================================================================
-- 1. Batch UPPER: update stock helpers to uppercase batch on input
-- ============================================================================
create or replace function hb_item_stock_upsert(
  p_shop_id text, p_item_name text, p_pack text, p_batch text,
  p_qty numeric, p_units integer, p_mrp numeric, p_exp_date timestamp
) returns void language plpgsql as $$
declare
  v_item_id text;
  v_batch text := upper(nullif(btrim(coalesce(p_batch,'')), ''));
begin
  select i.id into v_item_id
  from "Item" i
  where i."shopId" = p_shop_id and lower(i.name) = lower(btrim(coalesce(p_item_name,'')));

  if v_item_id is null then
    insert into "Item"(id, "shopId", name, pack, "updatedAt")
    values (gen_random_uuid()::text, p_shop_id, btrim(p_item_name), nullif(btrim(coalesce(p_pack,'')),''), now())
    on conflict ("shopId", name) do update set "updatedAt" = now()
    returning id into v_item_id;
  end if;

  update "ItemStock" s
  set qty = s.qty + coalesce(p_qty,0),
      units = coalesce(s.units,0) + coalesce(p_units,0),
      pack = coalesce(nullif(btrim(coalesce(p_pack,'')),''), s.pack),
      mrp = coalesce(p_mrp, s.mrp),
      "expDate" = coalesce(p_exp_date, s."expDate"),
      "updatedAt" = now()
  where s."shopId" = p_shop_id
    and s."itemId" = v_item_id
    and ((s.batch is null and v_batch is null) or s.batch = v_batch);

  if not found then
    insert into "ItemStock"(id, "shopId", "itemId", batch, pack, qty, units, mrp, "expDate", "updatedAt")
    values (gen_random_uuid()::text, p_shop_id, v_item_id, v_batch, nullif(btrim(coalesce(p_pack,'')),''), coalesce(p_qty,0), coalesce(p_units,0), p_mrp, p_exp_date, now());
  end if;
end;
$$;

create or replace function hb_item_stock_reduce(
  p_shop_id text, p_item_name text, p_batch text, p_qty numeric, p_units integer
) returns void language plpgsql as $$
declare
  v_item_id text;
  v_batch text := upper(nullif(btrim(coalesce(p_batch,'')), ''));
  v_stock_id text;
  v_qty numeric;
  v_units integer;
begin
  select i.id into v_item_id
  from "Item" i
  where i."shopId" = p_shop_id and lower(i.name) = lower(btrim(coalesce(p_item_name,'')));
  if v_item_id is null then return; end if;

  select s.id, s.qty, coalesce(s.units,0)
  into v_stock_id, v_qty, v_units
  from "ItemStock" s
  where s."shopId" = p_shop_id
    and s."itemId" = v_item_id
    and ((s.batch is null and v_batch is null) or s.batch = v_batch)
  order by s."updatedAt" desc
  limit 1;

  if v_stock_id is null then return; end if;

  v_qty := v_qty - coalesce(p_qty,0);
  v_units := v_units - coalesce(p_units,0);

  if v_qty <= 0 and v_units <= 0 then
    delete from "ItemStock" where id = v_stock_id and "shopId" = p_shop_id;
  else
    update "ItemStock"
    set qty = greatest(v_qty,0), units = greatest(v_units,0), "updatedAt" = now()
    where id = v_stock_id and "shopId" = p_shop_id;
  end if;
end;
$$;

create or replace function hb_item_stock_check(p_shop_id text, p_item_name text, p_batch text, p_qty numeric)
returns boolean language plpgsql stable as $$
declare
  v_item_id text;
  v_batch text := upper(nullif(btrim(coalesce(p_batch,'')), ''));
  v_available numeric;
begin
  select i.id into v_item_id
  from "Item" i
  where i."shopId" = p_shop_id and lower(i.name) = lower(btrim(coalesce(p_item_name,'')));
  if v_item_id is null then return false; end if;

  select coalesce(s.qty, 0) into v_available
  from "ItemStock" s
  where s."shopId" = p_shop_id
    and s."itemId" = v_item_id
    and ((s.batch is null and v_batch is null) or s.batch = v_batch)
  order by s."updatedAt" desc limit 1;

  return coalesce(v_available, 0) >= coalesce(p_qty, 0);
end;
$$;

-- Also uppercase batch in reconcile
create or replace function hb_stock_reconcile(
  p_shop_id text, p_item_id text, p_batch text, p_new_qty numeric, p_new_units integer
) returns jsonb language plpgsql as $$
declare
  v_stock_id text;
  v_old_qty numeric;
  v_old_units integer;
  v_delta numeric;
  v_batch text := upper(nullif(btrim(coalesce(p_batch,'')), ''));
  v_new_qty numeric := greatest(coalesce(p_new_qty,0),0);
  v_new_units integer := greatest(coalesce(p_new_units,0),0);
begin
  select s.id, coalesce(s.qty,0), coalesce(s.units,0)
  into v_stock_id, v_old_qty, v_old_units
  from "ItemStock" s
  where s."shopId" = p_shop_id
    and s."itemId" = p_item_id
    and ((s.batch is null and v_batch is null) or s.batch = v_batch)
  order by s."updatedAt" desc limit 1;

  if v_stock_id is null then
    insert into "ItemStock"(id,"shopId","itemId",batch,qty,units,"updatedAt")
    values (gen_random_uuid()::text,p_shop_id,p_item_id,v_batch,v_new_qty,v_new_units,now())
    returning id into v_stock_id;
    v_old_qty := 0; v_old_units := 0;
  else
    update "ItemStock" set qty=v_new_qty, units=v_new_units, "updatedAt"=now()
    where id=v_stock_id and "shopId"=p_shop_id;
  end if;

  v_delta := v_new_qty - v_old_qty;
  if abs(v_delta) > 0 then
    insert into "StoreReconciliation"(id,"shopId","itemStockId","itemName",batch,qty,"totalUnits","isUp",amount,"createdAt")
    select gen_random_uuid()::text, p_shop_id, v_stock_id,
         i.name, abs(v_delta), abs(v_new_units - v_old_units), v_batch, 0, now()
    from "Item" i where i.id = p_item_id;
  end if;

  return jsonb_build_object('ok', true, 'delta', v_delta);
end;
$$;

-- ============================================================================
-- 2. Uppercase existing batch data in ItemStock, BillDetail, InvoiceDetail, etc.
-- ============================================================================
update "ItemStock" set batch = upper(batch) where batch is not null and batch <> upper(batch);
update "BillDetail" set batch = upper(batch) where batch is not null and batch <> upper(batch);
update "InvoiceDetail" set batch = upper(batch) where batch is not null and batch <> upper(batch);
update "CustomerCreditNoteDetail" set batch = upper(batch) where batch is not null and batch <> upper(batch);
update "DistributorCreditNoteDetail" set batch = upper(batch) where batch is not null and batch <> upper(batch);
update "StoreReconciliation" set batch = upper(batch) where batch is not null and batch <> upper(batch);

-- ============================================================================
-- 3. Bill save: require batch for non-manual bills, block edit if paid
-- ============================================================================
-- The has_payments check already exists (line 64-66 in current hb_bill_save).
-- Add batch_required check. Batch is only required for bill_type 1 (normal purchase).
-- Bill type 2 = cash/quick, type 3 = manual amount.

-- We update hb_bill_save to: uppercase batch in line insert, require batch for type=1.
-- The edit guard for has_payments already exists. No change needed there.

-- Patch: uppercase batch in bill detail insert and in delta matching
create or replace function hb_bill_save(
  p_shop_id text, p_id text, p_account_id text, p_bill_number text, p_bill_type integer,
  p_bill_date timestamp, p_memo text, p_client text, p_details jsonb,
  p_amount_paid numeric default 0, p_receipt_no text default null,
  p_use_credit boolean default false, p_amount numeric default 0,
  p_markup numeric default 0, p_discount_pct numeric default 0,
  p_user_id text default null
)
returns jsonb
language plpgsql
as $$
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
  v_amount_paid numeric := round(greatest(coalesce(p_amount_paid, 0), 0), 2);
  v_cash_applied numeric := 0; v_over numeric := 0;
  v_is_edit boolean := false;
  v_old_qty numeric; v_old_units integer;
  v_delta_qty numeric; v_delta_units integer;
  v_match_id integer;
  v_rem record;
  v_batch text;
begin
  if v_number = '' then return jsonb_build_object('ok', false, 'code', 'number_required'); end if;
  if v_bill_type not in (1, 2, 3) then return jsonb_build_object('ok', false, 'code', 'bad_type'); end if;

  select a.id into v_account_id
  from "Account" a
  where a.id = nullif(btrim(coalesce(p_account_id, '')), '') and a."shopId" = p_shop_id for update;
  if v_account_id is null then return jsonb_build_object('ok', false, 'code', 'account_required'); end if;

  if v_bill_type = 3 then
    if round(greatest(coalesce(p_amount,0),0),2) <= 0 then return jsonb_build_object('ok', false, 'code', 'no_items'); end if;
  else
    if p_details is null or jsonb_typeof(p_details) <> 'array' or jsonb_array_length(p_details) = 0 then
      return jsonb_build_object('ok', false, 'code', 'no_items');
    end if;
    -- Validate batch required for normal bills (type 1)
    if v_bill_type = 1 then
      for v_line in select value from jsonb_array_elements(p_details) loop
        if nullif(btrim(coalesce(v_line->>'itemName','')), '') is not null
           and nullif(btrim(coalesce(v_line->>'batch','')), '') is null then
          return jsonb_build_object('ok', false, 'code', 'batch_required',
            'item', coalesce(v_line->>'itemName',''));
        end if;
      end loop;
    end if;
  end if;

  select b.id into v_existing_id
  from "Bill" b where b."shopId" = p_shop_id and b."billNumber" = v_number and (v_id is null or b.id <> v_id)
  limit 1;
  if v_existing_id is not null then return jsonb_build_object('ok', false, 'code', 'duplicate_number'); end if;

  if v_id is not null then
    v_is_edit := true;
    select b."billType" into v_old_type from "Bill" b where b.id=v_id and b."shopId"=p_shop_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
    if exists (select 1 from "BillPaymentDetail" d where d."billId"=v_id and d."shopId"=p_shop_id) then
      return jsonb_build_object('ok', false, 'code', 'has_payments');
    end if;

    if coalesce(v_old_type, 1) <> 3 then
      create temp table _old_bill_lines (
        rid serial primary key,
        item_key text,
        batch text,
        qty numeric,
        units integer,
        matched boolean default false
      ) on commit drop;

      insert into _old_bill_lines (item_key, batch, qty, units)
      select lower(btrim(coalesce(d."itemName",''))),
             upper(nullif(btrim(coalesce(d.batch,'')), '')),
             coalesce(d.qty, 0) + coalesce(d.free, 0),
             coalesce(d."totalUnits", 0)
      from "BillDetail" d
      where d."billId" = v_id and d."shopId" = p_shop_id;
    end if;

    delete from "BillPaymentDetail" where "billId"=v_id and "shopId"=p_shop_id;
    delete from "BillPayment" p where p."shopId"=p_shop_id and p."payeeId"=v_account_id
      and not exists (select 1 from "BillPaymentDetail" d where d."billPaymentId"=p.id);
    delete from "BillDetail" where "billId"=v_id and "shopId"=p_shop_id;
    update "Bill" set "accountId"=v_account_id,"billNumber"=v_number,"billType"=v_bill_type,"billDate"=v_bill_date,"memo"=nullif(btrim(coalesce(p_memo,'')),''),"client"=nullif(btrim(coalesce(p_client,'')) ,''),"updatedAt"=now()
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
      v_line_amount := round(greatest(v_qty - v_free, 0) * v_rate, 2);
      v_line_vat := round(v_line_amount * v_vat_pct / 100, 2);
      v_line_discount := round((v_line_amount + v_line_vat) * v_disc_pct / 100, 2);
      v_batch := upper(nullif(btrim(coalesce(v_line->>'batch','')),''));
      insert into "BillDetail"(id,"shopId","billId","itemName",pack,qty,"totalUnits",batch,mrp,"expDate",rate,discount,vat,amount,free,"hsnCode","sortOrder")
      values (gen_random_uuid()::text,p_shop_id,v_id,nullif(btrim(coalesce(v_line->>'itemName','')),''),nullif(btrim(coalesce(v_line->>'pack','')),''),v_qty,nullif(btrim(coalesce(v_line->>'totalUnits','')),'')::integer,v_batch,nullif(v_line->>'mrp','')::numeric,nullif(v_line->>'expDate','')::timestamp,v_rate,v_disc_pct,v_vat_pct,v_line_amount,case when v_free=0 then null else v_free end,nullif(btrim(coalesce(v_line->>'hsnCode','')),''),(v_ord-1)::integer);

      if v_is_edit and coalesce(v_old_type, 1) <> 3 then
        select o.rid, o.qty, o.units into v_match_id, v_old_qty, v_old_units
        from _old_bill_lines o
        where o.item_key = lower(btrim(coalesce(v_line->>'itemName','')))
          and ((o.batch is null and v_batch is null) or o.batch = v_batch)
          and not o.matched
        order by o.rid limit 1;

        if found then
          update _old_bill_lines set matched = true where rid = v_match_id;
          v_delta_qty := (v_qty + v_free) - v_old_qty;
          v_delta_units := coalesce(nullif(btrim(coalesce(v_line->>'totalUnits','')),'')::integer,0) - v_old_units;
          if v_delta_qty > 0 then
            perform hb_item_stock_upsert(p_shop_id, v_line->>'itemName', v_line->>'pack', v_batch,
              v_delta_qty, greatest(v_delta_units, 0),
              nullif(v_line->>'mrp','')::numeric, nullif(v_line->>'expDate','')::timestamp);
          elsif v_delta_qty < 0 then
            perform hb_item_stock_reduce(p_shop_id, v_line->>'itemName', v_batch,
              abs(v_delta_qty), greatest(-v_delta_units, 0));
          else
            update "ItemStock" s
            set mrp = coalesce(nullif(v_line->>'mrp','')::numeric, s.mrp),
                "expDate" = coalesce(nullif(v_line->>'expDate','')::timestamp, s."expDate"),
                "updatedAt" = now()
            where s."shopId" = p_shop_id
              and s."itemId" = (select i.id from "Item" i where i."shopId" = p_shop_id and lower(i.name) = lower(btrim(coalesce(v_line->>'itemName',''))))
              and ((s.batch is null and v_batch is null) or s.batch = v_batch);
          end if;
        else
          perform hb_item_stock_upsert(p_shop_id, v_line->>'itemName', v_line->>'pack', v_batch,
            v_qty+v_free, coalesce(nullif(btrim(coalesce(v_line->>'totalUnits','')),'')::integer,0),
            nullif(v_line->>'mrp','')::numeric, nullif(v_line->>'expDate','')::timestamp);
        end if;
      else
        perform hb_item_stock_upsert(p_shop_id, v_line->>'itemName', v_line->>'pack', v_batch,
          v_qty+v_free, coalesce(nullif(btrim(coalesce(v_line->>'totalUnits','')),'')::integer,0),
          nullif(v_line->>'mrp','')::numeric, nullif(v_line->>'expDate','')::timestamp);
      end if;

      v_total := v_total + v_line_amount; v_vat := v_vat + v_line_vat; v_discount := v_discount + v_line_discount; v_count := v_count + 1;
    end loop;

    if v_is_edit and coalesce(v_old_type, 1) <> 3 then
      for v_rem in select o.item_key, o.batch, o.qty, o.units from _old_bill_lines o where not o.matched loop
        perform hb_item_stock_reduce(p_shop_id, v_rem.item_key, v_rem.batch, v_rem.qty, v_rem.units);
      end loop;
    end if;

    if v_count = 0 then return jsonb_build_object('ok', false, 'code', 'no_items'); end if;
    v_total := round(v_total,2); v_vat := round(v_vat,2); v_discount := round(v_discount,2);
    v_bill_amount := round(v_total + v_vat - v_discount, 2);
  end if;

  select coalesce(sum(d."amountPaid"),0) into v_paid_before from "BillPaymentDetail" d where d."billId"=v_id and d."shopId"=p_shop_id;
  v_due := greatest(round(v_bill_amount - v_paid_before, 2), 0);
  v_cash_applied := round(least(v_amount_paid, v_due), 2);
  v_over := round(v_amount_paid - v_cash_applied, 2);
  v_balance := round(v_bill_amount - v_paid_before - v_cash_applied, 2);
  v_paid := v_balance <= 0;
  if v_paid then v_balance := 0; end if;

  if v_amount_paid > 0 or v_over > 0 then
    v_payment_id := gen_random_uuid()::text;
    insert into "BillPayment"(id,"shopId","payeeId",amount,"payMethod",credit,"creditAmount","creditSource","creditOriginal","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_payment_id,p_shop_id,v_account_id,v_amount_paid,1,v_over > 0,v_over,
            case when v_over > 0 then 'OVERPAYMENT' else 'PAYMENT' end, v_over, p_user_id,
            nullif(btrim(coalesce(p_memo,'')) ,''),v_bill_date,nullif(btrim(coalesce(p_receipt_no,'')) ,''),now());
    if v_cash_applied > 0 then
      insert into "BillPaymentDetail"(id,"shopId","billPaymentId","billId","billNumber","amountPaid","billBalance","createdBy")
      values (gen_random_uuid()::text,p_shop_id,v_payment_id,v_id,v_number,v_cash_applied,v_balance,p_user_id);
    end if;
    if v_over > 0 then
      update "Account" set "creditAvailable" = round("creditAvailable" + v_over, 2), "updatedAt" = now()
      where id = v_account_id and "shopId" = p_shop_id;
    end if;
  end if;

  update "Bill" set "totalAmount"=round(v_total,2),"vatAmount"=round(v_vat,2),"discountAmount"=round(v_discount,2),"billAmount"=v_bill_amount,"balance"=v_balance,"paid"=v_paid,"updatedAt"=now() where id=v_id and "shopId"=p_shop_id;
  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok', true, 'id', v_id, 'bill_number', v_number, 'bill_amount', v_bill_amount, 'balance', v_balance, 'credit', v_over, 'credit_applied', 0);
end;
$$;

-- ============================================================================
-- 4. Customer history (opening, invoices, payments, credit notes)
-- ============================================================================
create or replace function hb_customer_history(p_shop_id text, p_account_id text)
returns table(
  entry_date timestamp, entry_type text, reference text, debit numeric, credit numeric, balance numeric, memo text
) language sql stable as $$
  select s.d, s.t, s.r, s.dr, s.cr,
         sum(s.dr - s.cr) over (order by s.d, s.sk) as balance,
         s.m
  from (
    select a."createdAt" as d, 'Opening Balance'::text as t, ''::text as r,
           greatest(coalesce(a."openingBalance",0),0)::numeric as dr, 0::numeric as cr, ''::text as m, 0 as sk
    from "Account" a
    where a.id = p_account_id and a."shopId" = p_shop_id and a."isCustomer"
      and coalesce(a."openingBalance",0) <> 0

    union all

    select i."invoiceDate", 'Invoice'::text, i."invoiceNumber"::text,
           i."invoiceAmount", 0::numeric, coalesce(i.memo,''), 1
    from "Invoice" i
    where i."shopId" = p_shop_id and i."accountId" = p_account_id
      and i."invoiceNumber" > 0

    union all

    select p."paymentDate", 'Payment'::text, coalesce(p."receiptNo",''),
           0::numeric, p.amount, coalesce(p.memo,''), 2
    from "Payment" p
    where p."shopId" = p_shop_id and p."payeeId" = p_account_id

    union all

    select cn."noteDate", 'Credit Note'::text, cn."creditNoteNumber"::text,
           0::numeric, cn."invoiceAmount", coalesce(cn.memo,''), 3
    from "CustomerCreditNote" cn
    where cn."shopId" = p_shop_id and cn."accountId" = p_account_id
  ) s
  order by s.d, s.sk;
$$;

-- ============================================================================
-- 5. Distributor history (opening, bills, payments, credit notes)
-- ============================================================================
create or replace function hb_distributor_history(p_shop_id text, p_account_id text)
returns table(
  entry_date timestamp, entry_type text, reference text, debit numeric, credit numeric, balance numeric, memo text
) language sql stable as $$
  select s.d, s.t, s.r, s.dr, s.cr,
         sum(s.dr - s.cr) over (order by s.d, s.sk) as balance,
         s.m
  from (
    select a."createdAt" as d, 'Opening Balance'::text as t, ''::text as r,
           greatest(coalesce(a."openingBalance",0),0)::numeric as dr, 0::numeric as cr, ''::text as m, 0 as sk
    from "Account" a
    where a.id = p_account_id and a."shopId" = p_shop_id and not a."isCustomer"
      and coalesce(a."openingBalance",0) <> 0

    union all

    select b."billDate", 'Bill'::text, b."billNumber",
           b."billAmount", 0::numeric, coalesce(b.memo,''), 1
    from "Bill" b
    where b."shopId" = p_shop_id and b."accountId" = p_account_id
      and b."billNumber" <> p_account_id

    union all

    select bp."paymentDate", 'Payment'::text, coalesce(bp."receiptNo",''),
           0::numeric, bp.amount, coalesce(bp.memo,''), 2
    from "BillPayment" bp
    where bp."shopId" = p_shop_id and bp."payeeId" = p_account_id

    union all

    select cn."noteDate", 'Credit Note'::text, cn."creditNoteNumber"::text,
           0::numeric, cn."billAmount", coalesce(cn.memo,''), 3
    from "DistributorCreditNote" cn
    where cn."shopId" = p_shop_id and cn."accountId" = p_account_id
  ) s
  order by s.d, s.sk;
$$;
