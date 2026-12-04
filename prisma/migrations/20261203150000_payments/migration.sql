-- Payments: customer receipts (Payment/PaymentDetail) and distributor
-- payments (BillPayment/BillPaymentDetail).
--
-- Legacy rules kept here:
--   * a payment is one receipt/cheque for an account, allocated over open
--     invoices (customers) or open bills (distributors)
--   * money left over is kept on the account as a retainer (customers) or
--     credit (distributors)
--   * `payMethod`: 1 cash, 2 use retainer/credit, 3 refund, 4 cheque,
--     5 net banking, 6 debit card, 7 credit card
--   * deleting a receipt re-opens the documents it paid

-- Rebuild one invoice's paid flag/balance from all of its receipts.
create or replace function hb_invoice_recalc(p_shop_id text, p_invoice_id text)
returns void
language plpgsql
as $$
declare
  v_amount numeric;
  v_type   integer;
  v_paid   numeric;
  v_balance numeric;
  v_is_paid boolean;
begin
  select i."invoiceAmount", i."invoiceType"
  into v_amount, v_type
  from "Invoice" i
  where i.id = p_invoice_id
    and i."shopId" = p_shop_id;

  if not found then
    return;
  end if;

  select coalesce(round(sum(pd."amountPaid"), 2), 0)
  into v_paid
  from "PaymentDetail" pd
  where pd."invoiceId" = p_invoice_id
    and pd."shopId" = p_shop_id;

  v_balance := round(v_amount - v_paid, 2);
  v_is_paid := v_balance <= 0 or v_type = 4;

  if v_is_paid then
    v_balance := 0;
  end if;

  update "Invoice"
  set balance = v_balance,
      paid = v_is_paid,
      "updatedAt" = now()
  where id = p_invoice_id
    and "shopId" = p_shop_id;
end;
$$;

-- Rebuild one bill's paid flag/balance from all of its receipts.
create or replace function hb_bill_recalc(p_shop_id text, p_bill_id text)
returns void
language plpgsql
as $$
declare
  v_amount  numeric;
  v_paid    numeric;
  v_balance numeric;
  v_is_paid boolean;
begin
  select b."billAmount"
  into v_amount
  from "Bill" b
  where b.id = p_bill_id
    and b."shopId" = p_shop_id;

  if not found then
    return;
  end if;

  select coalesce(round(sum(bpd."amountPaid"), 2), 0)
  into v_paid
  from "BillPaymentDetail" bpd
  where bpd."billId" = p_bill_id
    and bpd."shopId" = p_shop_id;

  v_balance := round(v_amount - v_paid, 2);
  v_is_paid := v_balance <= 0;

  if v_is_paid then
    v_balance := 0;
  end if;

  update "Bill"
  set balance = v_balance,
      paid = v_is_paid,
      "updatedAt" = now()
  where id = p_bill_id
    and "shopId" = p_shop_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reads
-- ---------------------------------------------------------------------------

create or replace function hb_payments_list(
  p_shop_id text,
  p_kind    text default 'customer',
  p_search  text default ''
)
returns table (
  id           text,
  kind         text,
  receipt_no   text,
  account_id   text,
  account_code text,
  account_name text,
  amount       numeric,
  allocated    numeric,
  unused       numeric,
  pay_method   integer,
  payment_date timestamp,
  memo         text,
  detail_count integer
)
language sql
stable
as $$
  select
    p.id,
    'customer'::text,
    p."receiptNo",
    p."payeeId",
    a."code",
    coalesce(
      nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''),
      a."parent",
      a."code"
    ),
    p."amount",
    coalesce((select round(sum(d."amountPaid"), 2) from "PaymentDetail" d where d."paymentId" = p.id), 0),
    round(p."amount" - coalesce((select sum(d."amountPaid") from "PaymentDetail" d where d."paymentId" = p.id), 0), 2),
    p."payMethod",
    p."paymentDate",
    p.memo,
    (select count(*)::integer from "PaymentDetail" d where d."paymentId" = p.id)
  from "Payment" p
  join "Account" a on a.id = p."payeeId"
  where p."shopId" = p_shop_id
    and coalesce(p_kind, 'customer') = 'customer'
    and (
      coalesce(p_search, '') = ''
      or coalesce(p."receiptNo", '') ilike '%' || p_search || '%'
      or coalesce(p.memo, '') ilike '%' || p_search || '%'
      or a."code" ilike '%' || p_search || '%'
      or coalesce(a."firstName", '') ilike '%' || p_search || '%'
      or coalesce(a."lastName", '') ilike '%' || p_search || '%'
      or coalesce(a."parent", '') ilike '%' || p_search || '%'
    )

  union all

  select
    bp.id,
    'distributor'::text,
    bp."receiptNo",
    bp."payeeId",
    a."code",
    coalesce(
      nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''),
      a."parent",
      a."code"
    ),
    bp."amount",
    coalesce((select round(sum(d."amountPaid"), 2) from "BillPaymentDetail" d where d."billPaymentId" = bp.id), 0),
    round(bp."amount" - coalesce((select sum(d."amountPaid") from "BillPaymentDetail" d where d."billPaymentId" = bp.id), 0), 2),
    bp."payMethod",
    bp."paymentDate",
    bp.memo,
    (select count(*)::integer from "BillPaymentDetail" d where d."billPaymentId" = bp.id)
  from "BillPayment" bp
  join "Account" a on a.id = bp."payeeId"
  where bp."shopId" = p_shop_id
    and coalesce(p_kind, 'customer') = 'distributor'
    and (
      coalesce(p_search, '') = ''
      or coalesce(bp."receiptNo", '') ilike '%' || p_search || '%'
      or coalesce(bp.memo, '') ilike '%' || p_search || '%'
      or a."code" ilike '%' || p_search || '%'
      or coalesce(a."firstName", '') ilike '%' || p_search || '%'
      or coalesce(a."lastName", '') ilike '%' || p_search || '%'
      or coalesce(a."parent", '') ilike '%' || p_search || '%'
    )

  order by 11 desc, 1;
$$;

create or replace function hb_payment_get(p_shop_id text, p_kind text, p_id text)
returns table (
  id           text,
  kind         text,
  receipt_no   text,
  account_id   text,
  account_code text,
  account_name text,
  amount       numeric,
  allocated    numeric,
  unused       numeric,
  pay_method   integer,
  payment_date timestamp,
  memo         text,
  detail_count integer
)
language sql
stable
as $$
  select *
  from hb_payments_list(p_shop_id, p_kind, '') x
  where x.id = p_id;
$$;

create or replace function hb_payment_details(p_shop_id text, p_kind text, p_id text)
returns table (
  doc_id     text,
  doc_number text,
  doc_date   timestamp,
  amount_paid numeric,
  doc_balance numeric
)
language sql
stable
as $$
  select d."invoiceId", d."invoiceNumber"::text, i."invoiceDate", d."amountPaid", d."invoiceBalance"
  from "PaymentDetail" d
  join "Invoice" i on i.id = d."invoiceId"
  where d."shopId" = p_shop_id
    and d."paymentId" = p_id
    and coalesce(p_kind, 'customer') = 'customer'

  union all

  select d."billId", d."billNumber", b."billDate", d."amountPaid", d."billBalance"
  from "BillPaymentDetail" d
  join "Bill" b on b.id = d."billId"
  where d."shopId" = p_shop_id
    and d."billPaymentId" = p_id
    and coalesce(p_kind, 'customer') = 'distributor'

  order by 3, 2;
$$;

create or replace function hb_payment_open_docs(
  p_shop_id text,
  p_kind    text,
  p_account_id text
)
returns table (
  doc_id     text,
  doc_number text,
  doc_date   timestamp,
  doc_amount numeric,
  balance    numeric
)
language sql
stable
as $$
  select i.id, i."invoiceNumber"::text, i."invoiceDate", i."invoiceAmount", i.balance
  from "Invoice" i
  where i."shopId" = p_shop_id
    and i."accountId" = p_account_id
    and i.balance > 0
    and not i.paid
    and i."invoiceType" <> 4
    and coalesce(p_kind, 'customer') = 'customer'

  union all

  select b.id, b."billNumber", b."billDate", b."billAmount", b.balance
  from "Bill" b
  where b."shopId" = p_shop_id
    and b."accountId" = p_account_id
    and b.balance > 0
    and not b.paid
    and coalesce(p_kind, 'customer') = 'distributor'

  order by 3, 2;
$$;

-- ---------------------------------------------------------------------------
-- Writes
-- ---------------------------------------------------------------------------

create or replace function hb_payment_save(
  p_shop_id      text,
  p_kind         text,
  p_account_id   text,
  p_amount       numeric,
  p_pay_method   integer,
  p_payment_date timestamp,
  p_memo         text,
  p_receipt_no   text,
  p_allocations  jsonb
)
returns jsonb
language plpgsql
as $$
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
  v_account     text;
  v_description text;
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
    and a."shopId" = p_shop_id;

  if v_account_id is null then
    return jsonb_build_object('ok', false, 'code', 'account_required');
  end if;

  if p_allocations is not null and jsonb_typeof(p_allocations) <> 'array' then
    return jsonb_build_object('ok', false, 'code', 'bad_document');
  end if;

  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb)) e
    group by e ->> 'docId'
    having count(*) > 1
  ) then
    return jsonb_build_object('ok', false, 'code', 'bad_document');
  end if;

  -- The allocations must point at this account's documents and not exceed
  -- their current balance. Validate before writing anything.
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
      where i.id = v_doc_id
        and i."shopId" = p_shop_id
        and i."accountId" = v_account_id;
    else
      select b.balance into v_doc_balance
      from "Bill" b
      where b.id = v_doc_id
        and b."shopId" = p_shop_id
        and b."accountId" = v_account_id;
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
      (id, "shopId", "payeeId", amount, "payMethod", retainer,
       "retainerAmount", memo, "paymentDate", "receiptNo", "updatedAt")
    values
      (v_id, p_shop_id, v_account_id, v_amount, v_method, v_unused > 0,
       v_unused, nullif(btrim(coalesce(p_memo, '')), ''), v_date,
       nullif(btrim(coalesce(p_receipt_no, '')), ''), now());

    for v_line in
      select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb))
    loop
      v_doc_id := v_line ->> 'docId';
      v_line_amount := round((v_line ->> 'amount')::numeric, 2);

      select i."invoiceNumber"::text into v_doc_number
      from "Invoice" i
      where i.id = v_doc_id and i."shopId" = p_shop_id;

      insert into "PaymentDetail"
        (id, "shopId", "paymentId", "invoiceId", "invoiceNumber",
         "amountPaid", "invoiceBalance")
      values
        (gen_random_uuid()::text, p_shop_id, v_id, v_doc_id,
         v_doc_number::integer, v_line_amount, 0);
    end loop;

    for v_line in
      select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb))
    loop
      v_doc_id := v_line ->> 'docId';
      perform hb_invoice_recalc(p_shop_id, v_doc_id);

      select i.balance into v_doc_balance
      from "Invoice" i
      where i.id = v_doc_id and i."shopId" = p_shop_id;

      update "PaymentDetail"
      set "invoiceBalance" = v_doc_balance
      where "paymentId" = v_id
        and "invoiceId" = v_doc_id
        and "shopId" = p_shop_id;
    end loop;

    if v_unused > 0 then
      update "Account"
      set "retainerAvailable" = "retainerAvailable" + v_unused,
          "updatedAt" = now()
      where id = v_account_id and "shopId" = p_shop_id;
    end if;
  else
    insert into "BillPayment"
      (id, "shopId", "payeeId", amount, "payMethod", credit,
       "creditAmount", memo, "paymentDate", "receiptNo", "updatedAt")
    values
      (v_id, p_shop_id, v_account_id, v_amount, v_method, v_unused > 0,
       v_unused, nullif(btrim(coalesce(p_memo, '')), ''), v_date,
       nullif(btrim(coalesce(p_receipt_no, '')), ''), now());

    for v_line in
      select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb))
    loop
      v_doc_id := v_line ->> 'docId';
      v_line_amount := round((v_line ->> 'amount')::numeric, 2);

      select b."billNumber" into v_doc_number
      from "Bill" b
      where b.id = v_doc_id and b."shopId" = p_shop_id;

      insert into "BillPaymentDetail"
        (id, "shopId", "billPaymentId", "billId", "billNumber",
         "amountPaid", "billBalance")
      values
        (gen_random_uuid()::text, p_shop_id, v_id, v_doc_id,
         v_doc_number, v_line_amount, 0);
    end loop;

    for v_line in
      select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb))
    loop
      v_doc_id := v_line ->> 'docId';
      perform hb_bill_recalc(p_shop_id, v_doc_id);

      select b.balance into v_doc_balance
      from "Bill" b
      where b.id = v_doc_id and b."shopId" = p_shop_id;

      update "BillPaymentDetail"
      set "billBalance" = v_doc_balance
      where "billPaymentId" = v_id
        and "billId" = v_doc_id
        and "shopId" = p_shop_id;
    end loop;

    if v_unused > 0 then
      update "Account"
      set "creditAvailable" = "creditAvailable" + v_unused,
          "updatedAt" = now()
      where id = v_account_id and "shopId" = p_shop_id;
    end if;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);

  return jsonb_build_object(
    'ok', true,
    'id', v_id,
    'amount', v_amount,
    'allocated', v_allocated,
    'unused', v_unused
  );
end;
$$;

create or replace function hb_payment_delete(p_shop_id text, p_kind text, p_id text)
returns jsonb
language plpgsql
as $$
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
    from "Payment" p
    where p.id = p_id and p."shopId" = p_shop_id;

    if not found then
      return jsonb_build_object('ok', false, 'code', 'not_found');
    end if;

    for v_doc in
      select distinct d."invoiceId"
      from "PaymentDetail" d
      where d."paymentId" = p_id and d."shopId" = p_shop_id
    loop
      delete from "PaymentDetail"
      where "paymentId" = p_id
        and "invoiceId" is not distinct from v_doc."invoiceId"
        and "shopId" = p_shop_id;

      perform hb_invoice_recalc(p_shop_id, v_doc."invoiceId");
    end loop;

    delete from "PaymentDetail" where "paymentId" = p_id and "shopId" = p_shop_id;
    delete from "Payment" where id = p_id and "shopId" = p_shop_id;

    update "Account"
    set "retainerAvailable" = greatest("retainerAvailable" - v_unused, 0),
        "updatedAt" = now()
    where id = v_account_id and "shopId" = p_shop_id;
  else
    select bp."payeeId", bp."creditAmount" into v_account_id, v_unused
    from "BillPayment" bp
    where bp.id = p_id and bp."shopId" = p_shop_id;

    if not found then
      return jsonb_build_object('ok', false, 'code', 'not_found');
    end if;

    for v_doc in
      select distinct d."billId"
      from "BillPaymentDetail" d
      where d."billPaymentId" = p_id and d."shopId" = p_shop_id
    loop
      delete from "BillPaymentDetail"
      where "billPaymentId" = p_id
        and "billId" is not distinct from v_doc."billId"
        and "shopId" = p_shop_id;

      perform hb_bill_recalc(p_shop_id, v_doc."billId");
    end loop;

    delete from "BillPaymentDetail" where "billPaymentId" = p_id and "shopId" = p_shop_id;
    delete from "BillPayment" where id = p_id and "shopId" = p_shop_id;

    update "Account"
    set "creditAvailable" = greatest("creditAvailable" - v_unused, 0),
        "updatedAt" = now()
    where id = v_account_id and "shopId" = p_shop_id;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);

  return jsonb_build_object('ok', true);
end;
$$;
