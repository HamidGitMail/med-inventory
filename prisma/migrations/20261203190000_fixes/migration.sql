-- Bugfix/performance pass: locking, validation, retainer/credit consistency.

-- ---------------------------------------------------------------------------
-- Bills: validate before mutating (already applied live; keep migration canonical)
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
    where b.id = v_id and b."shopId" = p_shop_id
    for update;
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
    if jsonb_typeof(v_line) <> 'object' then continue; end if;
    if nullif(btrim(coalesce(v_line ->> 'itemName', '')), '') is null then continue; end if;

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

-- ---------------------------------------------------------------------------
-- Bill delete: preserve credit when a deleted bill frees allocated payment money.
-- ---------------------------------------------------------------------------
create or replace function hb_bill_delete(p_shop_id text, p_id text)
returns jsonb
language plpgsql
as $$
declare
  v_account_id text;
  v_old record;
  v_pay record;
begin
  select b."accountId" into v_account_id
  from "Bill" b
  where b.id = p_id and b."shopId" = p_shop_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  -- Free allocated amount back to distributor credit on affected payments.
  for v_pay in
    select bpd."billPaymentId" as payment_id, round(sum(bpd."amountPaid"),2) as amt
    from "BillPaymentDetail" bpd
    where bpd."billId" = p_id and bpd."shopId" = p_shop_id
    group by bpd."billPaymentId"
  loop
    update "BillPayment"
    set "creditAmount" = round(coalesce("creditAmount",0) + v_pay.amt, 2),
        credit = true,
        "updatedAt" = now()
    where id = v_pay.payment_id and "shopId" = p_shop_id;

    update "Account"
    set "creditAvailable" = round(coalesce("creditAvailable",0) + v_pay.amt, 2),
        "updatedAt" = now()
    where id = v_account_id and "shopId" = p_shop_id;
  end loop;

  for v_old in
    select bd."itemName", bd.batch, bd.qty, coalesce(bd."totalUnits",0) as units
    from "BillDetail" bd where bd."billId" = p_id and bd."shopId" = p_shop_id
  loop
    perform hb_item_stock_reduce(p_shop_id, v_old."itemName", v_old.batch, v_old.qty, v_old.units);
  end loop;

  delete from "BillPaymentDetail" where "billId" = p_id and "shopId" = p_shop_id;

  -- Remove payments that have no details and no credit.
  delete from "BillPayment" bp
  where bp."shopId" = p_shop_id
    and bp."payeeId" = v_account_id
    and coalesce(bp."creditAmount",0) <= 0
    and not exists (
      select 1 from "BillPaymentDetail" bpd where bpd."billPaymentId" = bp.id
    );

  delete from "Bill" where id = p_id and "shopId" = p_shop_id;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok', true);
end;
$$;
-- ---------------------------------------------------------------------------
-- Invoice delete: preserve retainer when a deleted invoice frees allocated money.
-- ---------------------------------------------------------------------------
create or replace function hb_invoice_delete(p_shop_id text, p_id text)
returns jsonb
language plpgsql
as $$
declare
  v_account_id text;
  v_pay record;
begin
  select i."accountId" into v_account_id
  from "Invoice" i
  where i.id = p_id and i."shopId" = p_shop_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  for v_pay in
    select pd."paymentId" as payment_id, round(sum(pd."amountPaid"),2) as amt
    from "PaymentDetail" pd
    where pd."invoiceId" = p_id and pd."shopId" = p_shop_id
    group by pd."paymentId"
  loop
    update "Payment"
    set "retainerAmount" = round(coalesce("retainerAmount",0) + v_pay.amt, 2),
        retainer = true,
        "updatedAt" = now()
    where id = v_pay.payment_id and "shopId" = p_shop_id;

    update "Account"
    set "retainerAvailable" = round(coalesce("retainerAvailable",0) + v_pay.amt, 2),
        "updatedAt" = now()
    where id = v_account_id and "shopId" = p_shop_id;
  end loop;

  delete from "PaymentDetail" where "invoiceId" = p_id and "shopId" = p_shop_id;

  delete from "Payment" p
  where p."shopId" = p_shop_id
    and p."payeeId" = v_account_id
    and coalesce(p."retainerAmount",0) <= 0
    and not exists (
      select 1 from "PaymentDetail" pd where pd."paymentId" = p.id
    );

  delete from "Invoice" where id = p_id and "shopId" = p_shop_id;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Payment save: lock account and affected docs to avoid race/over-allocation.
-- ---------------------------------------------------------------------------
create or replace function hb_payment_save(p_shop_id text, p_kind text, p_account_id text, p_amount numeric, p_pay_method integer, p_payment_date timestamp without time zone, p_memo text, p_receipt_no text, p_allocations jsonb)
returns jsonb
language plpgsql
as $function$
declare
  v_kind        text := coalesce(p_kind, 'customer');
  v_id          text;
  v_account_id  text;
  v_amount      numeric := round(coalesce(p_amount, 0), 2);
  v_date        timestamp := coalesce(p_payment_date, now());
  v_method      integer := coalesce(p_pay_method, 1);
  v_allocated   numeric := 0;
  v_unused      numeric;
  v_line        jsonb;
  v_doc_id      text;
  v_line_amount numeric;
  v_doc_balance numeric;
  v_doc_number  text;
begin
  if v_kind not in ('customer', 'distributor') then
    return jsonb_build_object('ok', false, 'code', 'bad_type');
  end if;
  if v_amount <= 0 then
    return jsonb_build_object('ok', false, 'code', 'amount_required');
  end if;
  if v_method < 1 or v_method > 7 then
    return jsonb_build_object('ok', false, 'code', 'bad_type');
  end if;

  select a.id into v_account_id
  from "Account" a
  where a.id = nullif(btrim(coalesce(p_account_id, '')), '')
    and a."shopId" = p_shop_id
  for update;
  if v_account_id is null then
    return jsonb_build_object('ok', false, 'code', 'account_required');
  end if;

  if p_allocations is not null and jsonb_typeof(p_allocations) <> 'array' then
    return jsonb_build_object('ok', false, 'code', 'bad_document');
  end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb)) e
    group by e ->> 'docId' having count(*) > 1
  ) then
    return jsonb_build_object('ok', false, 'code', 'bad_document');
  end if;

  for v_line in
    select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb))
  loop
    v_doc_id := nullif(btrim(coalesce(v_line ->> 'docId', '')), '');
    v_line_amount := round(coalesce(nullif(v_line ->> 'amount', '')::numeric, 0), 2);
    if v_doc_id is null or v_line_amount <= 0 then
      return jsonb_build_object('ok', false, 'code', 'bad_document');
    end if;

    if v_kind = 'customer' then
      select i.balance into v_doc_balance
      from "Invoice" i
      where i.id = v_doc_id and i."shopId" = p_shop_id and i."accountId" = v_account_id
      for update;
    else
      select b.balance into v_doc_balance
      from "Bill" b
      where b.id = v_doc_id and b."shopId" = p_shop_id and b."accountId" = v_account_id
      for update;
    end if;

    if v_doc_balance is null then
      return jsonb_build_object('ok', false, 'code', 'bad_document');
    end if;
    if v_line_amount > v_doc_balance + 0.005 then
      return jsonb_build_object('ok', false, 'code', 'over_allocated');
    end if;
    v_allocated := v_allocated + v_line_amount;
  end loop;

  v_allocated := round(v_allocated, 2);
  if v_allocated > v_amount + 0.005 then
    return jsonb_build_object('ok', false, 'code', 'over_allocated');
  end if;
  v_unused := round(v_amount - v_allocated, 2);
  v_id := gen_random_uuid()::text;

  if v_kind = 'customer' then
    insert into "Payment"
      (id, "shopId", "payeeId", amount, "payMethod", retainer, "retainerAmount", memo, "paymentDate", "receiptNo", "updatedAt")
    values
      (v_id, p_shop_id, v_account_id, v_amount, v_method, v_unused > 0, v_unused,
       nullif(btrim(coalesce(p_memo, '')), ''), v_date, nullif(btrim(coalesce(p_receipt_no, '')), ''), now());

    for v_line in select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb))
    loop
      v_doc_id := v_line ->> 'docId';
      v_line_amount := round((v_line ->> 'amount')::numeric, 2);
      select i."invoiceNumber"::text into v_doc_number from "Invoice" i where i.id = v_doc_id and i."shopId" = p_shop_id;
      insert into "PaymentDetail" (id, "shopId", "paymentId", "invoiceId", "invoiceNumber", "amountPaid", "invoiceBalance")
      values (gen_random_uuid()::text, p_shop_id, v_id, v_doc_id, v_doc_number::integer, v_line_amount, 0);
    end loop;

    for v_line in select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb))
    loop
      v_doc_id := v_line ->> 'docId';
      perform hb_invoice_recalc(p_shop_id, v_doc_id);
      select i.balance into v_doc_balance from "Invoice" i where i.id = v_doc_id and i."shopId" = p_shop_id;
      update "PaymentDetail" set "invoiceBalance" = v_doc_balance
      where "paymentId" = v_id and "invoiceId" = v_doc_id and "shopId" = p_shop_id;
    end loop;

    if v_unused > 0 then
      update "Account" set "retainerAvailable" = "retainerAvailable" + v_unused, "updatedAt" = now()
      where id = v_account_id and "shopId" = p_shop_id;
    end if;
  else
    insert into "BillPayment"
      (id, "shopId", "payeeId", amount, "payMethod", credit, "creditAmount", memo, "paymentDate", "receiptNo", "updatedAt")
    values
      (v_id, p_shop_id, v_account_id, v_amount, v_method, v_unused > 0, v_unused,
       nullif(btrim(coalesce(p_memo, '')), ''), v_date, nullif(btrim(coalesce(p_receipt_no, '')), ''), now());

    for v_line in select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb))
    loop
      v_doc_id := v_line ->> 'docId';
      v_line_amount := round((v_line ->> 'amount')::numeric, 2);
      select b."billNumber" into v_doc_number from "Bill" b where b.id = v_doc_id and b."shopId" = p_shop_id;
      insert into "BillPaymentDetail" (id, "shopId", "billPaymentId", "billId", "billNumber", "amountPaid", "billBalance")
      values (gen_random_uuid()::text, p_shop_id, v_id, v_doc_id, v_doc_number, v_line_amount, 0);
    end loop;

    for v_line in select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb))
    loop
      v_doc_id := v_line ->> 'docId';
      perform hb_bill_recalc(p_shop_id, v_doc_id);
      select b.balance into v_doc_balance from "Bill" b where b.id = v_doc_id and b."shopId" = p_shop_id;
      update "BillPaymentDetail" set "billBalance" = v_doc_balance
      where "billPaymentId" = v_id and "billId" = v_doc_id and "shopId" = p_shop_id;
    end loop;

    if v_unused > 0 then
      update "Account" set "creditAvailable" = "creditAvailable" + v_unused, "updatedAt" = now()
      where id = v_account_id and "shopId" = p_shop_id;
    end if;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok', true, 'id', v_id, 'amount', v_amount, 'allocated', v_allocated, 'unused', v_unused);
end;
$function$;

-- Payment delete: lock payment row.
create or replace function hb_payment_delete(p_shop_id text, p_kind text, p_id text)
returns jsonb
language plpgsql
as $function$
declare
  v_kind       text := coalesce(p_kind, 'customer');
  v_account_id text;
  v_unused     numeric := 0;
  v_doc        record;
begin
  if v_kind not in ('customer', 'distributor') then
    return jsonb_build_object('ok', false, 'code', 'bad_type');
  end if;

  if v_kind = 'customer' then
    select p."payeeId", p."retainerAmount" into v_account_id, v_unused
    from "Payment" p where p.id = p_id and p."shopId" = p_shop_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;

    for v_doc in
      select distinct d."invoiceId" from "PaymentDetail" d
      where d."paymentId" = p_id and d."shopId" = p_shop_id
    loop
      delete from "PaymentDetail"
      where "paymentId" = p_id and "invoiceId" is not distinct from v_doc."invoiceId" and "shopId" = p_shop_id;
      perform hb_invoice_recalc(p_shop_id, v_doc."invoiceId");
    end loop;

    delete from "PaymentDetail" where "paymentId" = p_id and "shopId" = p_shop_id;
    delete from "Payment" where id = p_id and "shopId" = p_shop_id;
    update "Account" set "retainerAvailable" = greatest("retainerAvailable" - coalesce(v_unused,0), 0), "updatedAt" = now()
    where id = v_account_id and "shopId" = p_shop_id;
  else
    select bp."payeeId", bp."creditAmount" into v_account_id, v_unused
    from "BillPayment" bp where bp.id = p_id and bp."shopId" = p_shop_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;

    for v_doc in
      select distinct d."billId" from "BillPaymentDetail" d
      where d."billPaymentId" = p_id and d."shopId" = p_shop_id
    loop
      delete from "BillPaymentDetail"
      where "billPaymentId" = p_id and "billId" is not distinct from v_doc."billId" and "shopId" = p_shop_id;
      perform hb_bill_recalc(p_shop_id, v_doc."billId");
    end loop;

    delete from "BillPaymentDetail" where "billPaymentId" = p_id and "shopId" = p_shop_id;
    delete from "BillPayment" where id = p_id and "shopId" = p_shop_id;
    update "Account" set "creditAvailable" = greatest("creditAvailable" - coalesce(v_unused,0), 0), "updatedAt" = now()
    where id = v_account_id and "shopId" = p_shop_id;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok', true);
end;
$function$;
create or replace function hb_invoice_save(
  p_shop_id     text,
  p_id          text,
  p_account_id  text,
  p_invoice_type integer,
  p_invoice_date timestamp,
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
  v_id              text := nullif(btrim(coalesce(p_id, '')), '');
  v_account_id      text;
  v_number          integer;
  v_date            timestamp := coalesce(p_invoice_date, now());
  v_type            integer := coalesce(p_invoice_type, 1);
  v_line            jsonb;
  v_ord             integer;
  v_line_amount     numeric;
  v_line_vat        numeric;
  v_line_discount   numeric;
  v_total           numeric := 0;
  v_vat             numeric := 0;
  v_discount        numeric := 0;
  v_invoice_amount  numeric;
  v_paid_before     numeric;
  v_balance         numeric;
  v_paid            boolean;
  v_count           integer := 0;
  v_payment_id      text;
  v_amount_paid     numeric := round(greatest(coalesce(p_amount_paid, 0), 0), 2);
begin
  if v_type not in (1, 2, 3, 4) then
    return jsonb_build_object('ok', false, 'code', 'bad_type');
  end if;

  select a.id into v_account_id
  from "Account" a
  where a.id = nullif(btrim(coalesce(p_account_id, '')), '')
    and a."shopId" = p_shop_id;

  if v_account_id is null then
    return jsonb_build_object('ok', false, 'code', 'account_required');
  end if;

  if p_details is null
     or jsonb_typeof(p_details) <> 'array'
     or jsonb_array_length(p_details) = 0 then
    return jsonb_build_object('ok', false, 'code', 'no_items');
  end if;

  -- Validate before mutating.
  for v_line in select value from jsonb_array_elements(p_details)
  loop
    if jsonb_typeof(v_line) = 'object' and nullif(btrim(coalesce(v_line ->> 'itemName','')), '') is not null then
      v_count := v_count + 1;
    end if;
  end loop;
  if v_count = 0 then return jsonb_build_object('ok', false, 'code', 'no_items'); end if;
  v_count := 0;

  if v_id is null then
    select (coalesce(max(i."invoiceNumber"), 0) + 1)::integer
    into v_number
    from "Invoice" i
    where i."shopId" = p_shop_id;

    insert into "Invoice"
      (id, "shopId", "invoiceNumber", "accountId", "invoiceType", "invoiceDate",
       "client", "memo", "totalAmount", "vatAmount", "discountAmount",
       "invoiceAmount", "balance", "paid", "updatedAt")
    values
      (gen_random_uuid()::text, p_shop_id, v_number, v_account_id, v_type, v_date,
       nullif(btrim(coalesce(p_client, '')), ''),
       nullif(btrim(coalesce(p_memo, '')), ''),
       0, 0, 0, 0, 0, false, now())
    returning id into v_id;
  else
    select i."invoiceNumber" into v_number
    from "Invoice" i
    where i.id = v_id
      and i."shopId" = p_shop_id
    for update;

    if not found then
      return jsonb_build_object('ok', false, 'code', 'not_found');
    end if;

    delete from "InvoiceDetail"
    where "invoiceId" = v_id
      and "shopId" = p_shop_id;

    update "Invoice" set
      "accountId"   = v_account_id,
      "invoiceType" = v_type,
      "invoiceDate" = v_date,
      "client"      = nullif(btrim(coalesce(p_client, '')), ''),
      "memo"        = nullif(btrim(coalesce(p_memo, '')), ''),
      "updatedAt"   = now()
    where id = v_id
      and "shopId" = p_shop_id;
  end if;

  for v_line, v_ord in
    select value, ordinality
    from jsonb_array_elements(p_details) with ordinality
  loop
    if jsonb_typeof(v_line) <> 'object' or nullif(btrim(coalesce(v_line ->> 'itemName','')), '') is null then
      continue;
    end if;

    v_line_amount := round(
      coalesce(nullif(v_line ->> 'qty', '')::numeric, 0)
      * coalesce(nullif(v_line ->> 'rate', '')::numeric, 0), 2);
    v_line_vat := round(
      v_line_amount * coalesce(nullif(v_line ->> 'vat', '')::numeric, 0) / 100, 2);
    v_line_discount := round(
      (v_line_amount + v_line_vat)
      * coalesce(nullif(v_line ->> 'discount', '')::numeric, 0) / 100, 2);

    insert into "InvoiceDetail"
      (id, "shopId", "invoiceId", "itemName", pack, qty, "totalUnits", batch,
       mrp, "expDate", rate, discount, vat, amount, free, "hsnCode", "sortOrder")
    values
      (gen_random_uuid()::text, p_shop_id, v_id,
       nullif(btrim(coalesce(v_line ->> 'itemName', '')), ''),
       nullif(btrim(coalesce(v_line ->> 'pack', '')), ''),
       coalesce(nullif(v_line ->> 'qty', '')::numeric, 0),
       nullif(btrim(coalesce(v_line ->> 'totalUnits', '')), '')::integer,
       nullif(btrim(coalesce(v_line ->> 'batch', '')), ''),
       nullif(v_line ->> 'mrp', '')::numeric,
       nullif(v_line ->> 'expDate', '')::timestamp,
       nullif(v_line ->> 'rate', '')::numeric,
       nullif(v_line ->> 'discount', '')::numeric,
       nullif(v_line ->> 'vat', '')::numeric,
       v_line_amount,
       nullif(v_line ->> 'free', '')::numeric,
       nullif(btrim(coalesce(v_line ->> 'hsnCode', '')), ''),
       (v_ord - 1)::integer);

    v_total := v_total + v_line_amount;
    v_vat := v_vat + v_line_vat;
    v_discount := v_discount + v_line_discount;
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    return jsonb_build_object('ok', false, 'code', 'no_items');
  end if;

  v_total := round(v_total, 2);
  v_vat := round(v_vat, 2);
  v_discount := round(v_discount, 2);
  v_invoice_amount := round(v_total + v_vat - v_discount, 2);

  select coalesce(round(sum(pd."amountPaid"), 2), 0)
  into v_paid_before
  from "PaymentDetail" pd
  where pd."invoiceId" = v_id
    and pd."shopId" = p_shop_id;

  v_balance := round(v_invoice_amount - v_paid_before - v_amount_paid, 2);
  v_paid := v_balance <= 0 or v_type = 4;

  if v_paid then
    v_balance := 0;
  end if;

  if v_amount_paid > 0 then
    v_payment_id := gen_random_uuid()::text;

    insert into "Payment"
      (id, "shopId", "payeeId", amount, "payMethod", retainer,
       "retainerAmount", memo, "paymentDate", "receiptNo", "updatedAt")
    values
      (v_payment_id, p_shop_id, v_account_id, v_amount_paid, 1, false,
       0, nullif(btrim(coalesce(p_memo, '')), ''), v_date,
       nullif(btrim(coalesce(p_receipt_no, '')), ''), now());

    insert into "PaymentDetail"
      (id, "shopId", "paymentId", "invoiceId", "invoiceNumber",
       "amountPaid", "invoiceBalance")
    values
      (gen_random_uuid()::text, p_shop_id, v_payment_id, v_id, v_number,
       v_amount_paid, v_balance);
  end if;

  update "Invoice" set
    "totalAmount"    = v_total,
    "vatAmount"      = v_vat,
    "discountAmount" = v_discount,
    "invoiceAmount"  = v_invoice_amount,
    "balance"        = v_balance,
    "paid"           = v_paid,
    "updatedAt"      = now()
  where id = v_id
    and "shopId" = p_shop_id;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);

  return jsonb_build_object(
    'ok', true,
    'id', v_id,
    'invoice_number', v_number,
    'invoice_amount', v_invoice_amount,
    'balance', v_balance
  );
end;
$$;

