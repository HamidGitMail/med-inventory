-- Invoices (legacy Invoices + InvoiceDetails).
--
-- Legacy rules kept here:
--   * invoiceType: 1 Invoice, 2 Quick, 3 Manual, 4 Expense
--   * line amount  = qty * rate
--   * line vat     = amount * vat% / 100
--   * line discount= (amount + vat) * discount% / 100
--   * total        = sum(amount)
--   * invoiceAmount= total + vat - discount
--   * balance      = invoiceAmount - amount already received
--   * an invoice that is fully paid (balance <= 0), or an Expense, is paid
--     and has a zero balance
--   * the owning account's balance is the sum of its open invoice balances

alter table "InvoiceDetail"
  add column "sortOrder" integer not null default 0;

-- Recomputes Account.balance from the account's open invoices.
create or replace function hb_account_recalc_balance(p_shop_id text, p_account_id text)
returns void
language sql
as $$
  update "Account" a
  set balance = coalesce((
        select round(sum(i.balance), 2)
        from "Invoice" i
        where i."shopId" = p_shop_id
          and i."accountId" = p_account_id
      ), 0),
      "updatedAt" = now()
  where a.id = p_account_id
    and a."shopId" = p_shop_id;
$$;

-- ---------------------------------------------------------------------------
-- Reads
-- ---------------------------------------------------------------------------

create or replace function hb_invoice_next_number(p_shop_id text)
returns integer
language sql
stable
as $$
  select (coalesce(max(i."invoiceNumber"), 0) + 1)::integer
  from "Invoice" i
  where i."shopId" = p_shop_id;
$$;

create or replace function hb_invoices_list(
  p_shop_id text,
  p_filter  text default 'all',
  p_search  text default ''
)
returns table (
  id             text,
  invoice_number integer,
  invoice_type   integer,
  invoice_date   timestamp,
  account_id     text,
  account_code   text,
  account_name   text,
  total_amount   numeric,
  vat_amount     numeric,
  discount_amount numeric,
  invoice_amount numeric,
  paid_amount    numeric,
  balance        numeric,
  paid           boolean,
  memo           text,
  client         text,
  detail_count   integer
)
language sql
stable
as $$
  select
    i."id",
    i."invoiceNumber",
    i."invoiceType",
    i."invoiceDate",
    i."accountId",
    a."code",
    coalesce(
      nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''),
      a."parent",
      a."code"
    ) as account_name,
    i."totalAmount",
    i."vatAmount",
    i."discountAmount",
    i."invoiceAmount",
    coalesce((
      select round(sum(pd."amountPaid"), 2)
      from "PaymentDetail" pd
      where pd."invoiceId" = i."id"
        and pd."shopId" = i."shopId"
    ), 0) as paid_amount,
    i."balance",
    i."paid",
    i."memo",
    i."client",
    (select count(*)::integer from "InvoiceDetail" d where d."invoiceId" = i."id")
  from "Invoice" i
  join "Account" a on a."id" = i."accountId"
  where i."shopId" = p_shop_id
    and (
      coalesce(p_filter, 'all') = 'all'
      or (p_filter = 'paid' and i."paid")
      or (p_filter = 'unpaid' and not i."paid")
    )
    and (
      coalesce(p_search, '') = ''
      or cast(i."invoiceNumber" as text) ilike '%' || p_search || '%'
      or coalesce(i."memo", '') ilike '%' || p_search || '%'
      or coalesce(i."client", '') ilike '%' || p_search || '%'
      or a."code" ilike '%' || p_search || '%'
      or coalesce(a."firstName", '') ilike '%' || p_search || '%'
      or coalesce(a."lastName", '') ilike '%' || p_search || '%'
      or coalesce(a."parent", '') ilike '%' || p_search || '%'
    )
  order by i."invoiceNumber" desc;
$$;

create or replace function hb_invoice_get(p_shop_id text, p_id text)
returns table (
  id             text,
  invoice_number integer,
  invoice_type   integer,
  invoice_date   timestamp,
  account_id     text,
  account_code   text,
  account_name   text,
  total_amount   numeric,
  vat_amount     numeric,
  discount_amount numeric,
  invoice_amount numeric,
  paid_amount    numeric,
  balance        numeric,
  paid           boolean,
  memo           text,
  client         text,
  detail_count   integer
)
language sql
stable
as $$
  select *
  from hb_invoices_list(p_shop_id, 'all', '')
  where id = p_id;
$$;

create or replace function hb_invoice_details(p_shop_id text, p_invoice_id text)
returns table (
  id          text,
  item_name   text,
  pack        text,
  qty         numeric,
  total_units integer,
  batch       text,
  mrp         numeric,
  exp_date    timestamp,
  rate        numeric,
  discount    numeric,
  vat         numeric,
  amount      numeric,
  free        numeric,
  hsn_code    text
)
language sql
stable
as $$
  select
    d.id, d."itemName", d.pack, d.qty, d."totalUnits", d.batch,
    d.mrp, d."expDate", d.rate, d.discount, d.vat, d.amount, d.free,
    d."hsnCode"
  from "InvoiceDetail" d
  where d."shopId" = p_shop_id
    and d."invoiceId" = p_invoice_id
  order by d."sortOrder" asc, d.id asc;
$$;

-- ---------------------------------------------------------------------------
-- Writes
-- ---------------------------------------------------------------------------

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

create or replace function hb_invoice_delete(p_shop_id text, p_id text)
returns jsonb
language plpgsql
as $$
declare
  v_account_id text;
begin
  select i."accountId" into v_account_id
  from "Invoice" i
  where i.id = p_id
    and i."shopId" = p_shop_id;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  delete from "PaymentDetail"
  where "invoiceId" = p_id
    and "shopId" = p_shop_id;

  -- Remove receipts that no longer pay anything.
  delete from "Payment" p
  where p."shopId" = p_shop_id
    and p."payeeId" = v_account_id
    and not exists (
      select 1 from "PaymentDetail" pd where pd."paymentId" = p.id
    );

  delete from "Invoice"
  where id = p_id
    and "shopId" = p_shop_id;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);

  return jsonb_build_object('ok', true);
end;
$$;
