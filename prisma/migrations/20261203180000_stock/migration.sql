-- Stock / receive items / reconciliation.
-- Bills now update ItemStock (legacy ItemsAvailable behaviour).
-- Stock is tracked by (shop, item, batch) where item is resolved by name.

create or replace function hb_item_stock_upsert(
  p_shop_id text,
  p_item_name text,
  p_pack text,
  p_batch text,
  p_qty numeric,
  p_units integer,
  p_mrp numeric,
  p_exp_date timestamp
) returns void
language plpgsql as $$
declare
  v_item_id text;
  v_batch text := nullif(btrim(coalesce(p_batch,'')), '');
begin
  select i.id into v_item_id
  from "Item" i
  where i."shopId" = p_shop_id and lower(i.name) = lower(btrim(coalesce(p_item_name,'')));

  if v_item_id is null then
    -- Keep stock traceable even for free-text items by creating a catalogue item.
    insert into "Item"(id, "shopId", name, pack, "updatedAt")
    values (gen_random_uuid()::text, p_shop_id, btrim(p_item_name), nullif(btrim(coalesce(p_pack,'')),''), now())
    on conflict ("shopId", name) do update set "updatedAt" = now()
    returning id into v_item_id;
  end if;

  -- Match existing stock row by item+batch (null batches match null).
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
  p_shop_id text,
  p_item_name text,
  p_batch text,
  p_qty numeric,
  p_units integer
) returns void
language plpgsql as $$
declare
  v_item_id text;
  v_batch text := nullif(btrim(coalesce(p_batch,'')), '');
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

-- Stock reads / reconciliation
create or replace function hb_stock_list(p_shop_id text, p_search text default '')
returns table (
  id text, item_id text, item_name text, batch text, pack text, qty numeric, units integer, mrp numeric, exp_date timestamp, updated_at timestamp
)
language sql stable as $$
  select s.id, s."itemId", i.name, s.batch, s.pack, s.qty, coalesce(s.units,0), s.mrp, s."expDate", s."updatedAt"
  from "ItemStock" s
  join "Item" i on i.id = s."itemId"
  where s."shopId" = p_shop_id
    and (
      coalesce(p_search,'') = ''
      or i.name ilike '%' || p_search || '%'
      or coalesce(s.batch,'') ilike '%' || p_search || '%'
      or coalesce(s.pack,'') ilike '%' || p_search || '%'
    )
  order by i.name, s.batch nulls first, s."updatedAt" desc;
$$;

create or replace function hb_stock_reconcile(
  p_shop_id text, p_item_id text, p_batch text, p_new_qty numeric, p_new_units integer
) returns jsonb
language plpgsql as $$
declare
  v_item_id text;
  v_batch text := nullif(btrim(coalesce(p_batch,'')), '');
  v_stock_id text;
  v_old_qty numeric := 0;
  v_old_units integer := 0;
  v_new_qty numeric := greatest(coalesce(p_new_qty,0),0);
  v_new_units integer := greatest(coalesce(p_new_units,0),0);
  v_delta numeric;
begin
  select i.id into v_item_id from "Item" i where i.id = p_item_id and i."shopId" = p_shop_id;
  if v_item_id is null then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;

  select s.id, s.qty, coalesce(s.units,0) into v_stock_id, v_old_qty, v_old_units
  from "ItemStock" s
  where s."shopId" = p_shop_id and s."itemId" = v_item_id
    and ((s.batch is null and v_batch is null) or s.batch = v_batch)
  limit 1;

  if v_stock_id is null then
    insert into "ItemStock"(id, "shopId", "itemId", batch, qty, units, "updatedAt")
    values (gen_random_uuid()::text, p_shop_id, v_item_id, v_batch, v_new_qty, v_new_units, now())
    returning id into v_stock_id;
  else
    update "ItemStock"
    set qty = v_new_qty, units = v_new_units, "updatedAt" = now()
    where id = v_stock_id and "shopId" = p_shop_id;
  end if;

  v_delta := v_new_qty - v_old_qty;
  insert into "StoreReconciliation"(id, "shopId", "isUp", "itemName", qty, "totalUnits", batch, amount, "updatedAt")
  select gen_random_uuid()::text, p_shop_id, v_delta >= 0,
         i.name, abs(v_delta), abs(v_new_units - v_old_units), v_batch, 0, now()
  from "Item" i where i.id = v_item_id;

  return jsonb_build_object('ok', true, 'id', v_stock_id, 'delta', v_delta);
end;
$$;

create or replace function hb_reconciliations_list(p_shop_id text, p_search text default '')
returns table (
  id text, is_up boolean, item_name text, qty numeric, total_units numeric, batch text, created_at timestamp
)
language sql stable as $$
  select r.id, r."isUp", r."itemName", r.qty, r."totalUnits", r.batch, r."createdAt"
  from "StoreReconciliation" r
  where r."shopId" = p_shop_id
    and (coalesce(p_search,'') = '' or coalesce(r."itemName",'') ilike '%' || p_search || '%' or coalesce(r.batch,'') ilike '%' || p_search || '%')
  order by r."createdAt" desc, r.id desc;
$$;

-- Fixed bill save: validate before mutating stock/details.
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
    select b.id into v_existing_id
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
    -- Reverse old stock before replacing lines.
    for v_old in
      select bd."itemName", bd.batch, bd.qty, coalesce(bd."totalUnits",0) as units
      from "BillDetail" bd where bd."billId" = v_id and bd."shopId" = p_shop_id
    loop
      perform hb_item_stock_reduce(p_shop_id, v_old."itemName", v_old.batch, v_old.qty, v_old.units);
    end loop;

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

-- Replace bill delete to reverse stock.
create or replace function hb_bill_delete(p_shop_id text, p_id text)
returns jsonb
language plpgsql
as $$
declare
  v_account_id text;
  v_old record;
begin
  select b."accountId" into v_account_id
  from "Bill" b
  where b.id = p_id and b."shopId" = p_shop_id;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  for v_old in
    select bd."itemName", bd.batch, bd.qty, coalesce(bd."totalUnits",0) as units
    from "BillDetail" bd where bd."billId" = p_id and bd."shopId" = p_shop_id
  loop
    perform hb_item_stock_reduce(p_shop_id, v_old."itemName", v_old.batch, v_old.qty, v_old.units);
  end loop;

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
