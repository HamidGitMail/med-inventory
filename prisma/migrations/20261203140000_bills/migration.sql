-- Bills (legacy Bills + BillDetails) and purchase payments.
--
-- Legacy rules kept here:
--   * billType: 1 Bill, 2 Quick, 3 Manual
--   * a line bills only the paid quantity: (qty - free) * rate
--   * line vat     = line amount * vat% / 100
--   * line discount= (line amount + vat) * discount% / 100
--   * total        = sum(line amount)
--   * billAmount   = total + vat - discount
--   * balance      = billAmount - money already paid
--   * a bill whose balance is zero or less is paid and stores a zero balance
--   * the owning distributor's balance is the sum of its open bills
--
-- Store stock is intentionally not moved yet: the web app does not expose the
-- legacy ItemsAvailable screen, so a bill is treated as a purchase document.

alter table "BillDetail"
  add column "sortOrder" integer not null default 0;

alter table "Bill"
  add column "client" text;

-- Recompute the account balance from its open documents. Accounts can be both
-- a customer and a distributor in practice, so invoices and purchase bills are
-- added together.
create or replace function hb_account_recalc_balance(p_shop_id text, p_account_id text)
returns void
language sql
as $$
  update "Account" a
  set balance = coalesce((
        select round(sum(x.balance), 2)
        from (
          select i.balance
          from "Invoice" i
          where i."shopId" = p_shop_id
            and i."accountId" = p_account_id
          union all
          select b.balance
          from "Bill" b
          where b."shopId" = p_shop_id
            and b."accountId" = p_account_id
        ) x
      ), 0),
      "updatedAt" = now()
  where a.id = p_account_id
    and a."shopId" = p_shop_id;
$$;

-- ---------------------------------------------------------------------------
-- Reads
-- ---------------------------------------------------------------------------

create or replace function hb_bill_next_number(p_shop_id text)
returns text
language sql
stable
as $$
  select (
    coalesce(max(
      case when b."billNumber" ~ '^[0-9]+$' then b."billNumber"::bigint end
    ), 0) + 1
  )::text
  from "Bill" b
  where b."shopId" = p_shop_id;
$$;

create or replace function hb_bills_list(
  p_shop_id text,
  p_filter  text default 'all',
  p_search  text default ''
)
returns table (
  id              text,
  bill_number     text,
  bill_type       integer,
  bill_date       timestamp,
  account_id      text,
  account_code    text,
  account_name    text,
  total_amount    numeric,
  vat_amount      numeric,
  discount_amount numeric,
  bill_amount     numeric,
  paid_amount     numeric,
  balance         numeric,
  paid            boolean,
  memo            text,
  client          text,
  detail_count    integer
)
language sql
stable
as $$
  select
    b."id",
    b."billNumber",
    b."billType",
    b."billDate",
    b."accountId",
    a."code",
    coalesce(
      nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''),
      a."parent",
      a."code"
    ) as account_name,
    b."totalAmount",
    b."vatAmount",
    b."discountAmount",
    b."billAmount",
    coalesce((
      select round(sum(bpd."amountPaid"), 2)
      from "BillPaymentDetail" bpd
      where bpd."billId" = b."id"
        and bpd."shopId" = b."shopId"
    ), 0) as paid_amount,
    b."balance",
    b."paid",
    b."memo",
    b."client",
    (select count(*)::integer from "BillDetail" d where d."billId" = b."id")
  from "Bill" b
  join "Account" a on a."id" = b."accountId"
  where b."shopId" = p_shop_id
    and (
      coalesce(p_filter, 'all') = 'all'
      or (p_filter = 'paid' and b."paid")
      or (p_filter = 'unpaid' and not b."paid")
    )
    and (
      coalesce(p_search, '') = ''
      or b."billNumber" ilike '%' || p_search || '%'
      or coalesce(b."memo", '') ilike '%' || p_search || '%'
      or coalesce(b."client", '') ilike '%' || p_search || '%'
      or a."code" ilike '%' || p_search || '%'
      or coalesce(a."firstName", '') ilike '%' || p_search || '%'
      or coalesce(a."lastName", '') ilike '%' || p_search || '%'
      or coalesce(a."parent", '') ilike '%' || p_search || '%'
    )
  order by b."billDate" desc,
    case when b."billNumber" ~ '^[0-9]+$' then b."billNumber"::bigint end desc nulls last;
$$;

create or replace function hb_bill_get(p_shop_id text, p_id text)
returns table (
  id              text,
  bill_number     text,
  bill_type       integer,
  bill_date       timestamp,
  account_id      text,
  account_code    text,
  account_name    text,
  total_amount    numeric,
  vat_amount      numeric,
  discount_amount numeric,
  bill_amount     numeric,
  paid_amount     numeric,
  balance         numeric,
  paid            boolean,
  memo            text,
  client          text,
  detail_count    integer
)
language sql
stable
as $$
  select *
  from hb_bills_list(p_shop_id, 'all', '')
  where id = p_id;
$$;

create or replace function hb_bill_details(p_shop_id text, p_bill_id text)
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
  free        integer,
  hsn_code    text
)
language sql
stable
as $$
  select
    d.id, d."itemName", d.pack, d.qty, d."totalUnits", d.batch,
    d.mrp, d."expDate", d.rate, d.discount, d.vat, d.amount, d.free,
    d."hsnCode"
  from "BillDetail" d
  where d."shopId" = p_shop_id
    and d."billId" = p_bill_id
  order by d."sortOrder" asc, d.id asc;
$$;

-- ---------------------------------------------------------------------------
-- Writes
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
  v_id              text := nullif(btrim(coalesce(p_id, '')), '');
  v_account_id      text;
  v_number          text := btrim(coalesce(p_bill_number, ''));
  v_date            timestamp := coalesce(p_bill_date, now());
  v_type            integer := coalesce(p_bill_type, 1);
  v_line            jsonb;
  v_ord             integer;
  v_free            numeric;
  v_billable_qty    numeric;
  v_line_amount     numeric;
  v_line_vat        numeric;
  v_line_discount   numeric;
  v_total           numeric := 0;
  v_vat             numeric := 0;
  v_discount        numeric := 0;
  v_bill_amount     numeric;
  v_paid_before     numeric;
  v_balance         numeric;
  v_paid            boolean;
  v_count           integer := 0;
  v_payment_id      text;
  v_amount_paid     numeric := round(greatest(coalesce(p_amount_paid, 0), 0), 2);
begin
  if v_type not in (1, 2, 3) then
    return jsonb_build_object('ok', false, 'code', 'bad_type');
  end if;

  if v_number = '' then
    return jsonb_build_object('ok', false, 'code', 'number_required');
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

  if exists (
    select 1 from "Bill" b
    where b."shopId" = p_shop_id
      and b."billNumber" = v_number
      and (v_id is null or b.id <> v_id)
  ) then
    return jsonb_build_object('ok', false, 'code', 'duplicate_number');
  end if;

  if v_id is null then
    insert into "Bill"
      (id, "shopId", "billNumber", "accountId", "billType", "billDate",
       "client", "memo", "totalAmount", "vatAmount", "discountAmount",
       "billAmount", "balance", "paid", "updatedAt")
    values
      (gen_random_uuid()::text, p_shop_id, v_number, v_account_id, v_type, v_date,
       nullif(btrim(coalesce(p_client, '')), ''),
       nullif(btrim(coalesce(p_memo, '')), ''),
       0, 0, 0, 0, 0, false, now())
    returning id into v_id;
  else
    perform 1
    from "Bill" b
    where b.id = v_id
      and b."shopId" = p_shop_id
    for update;

    if not found then
      return jsonb_build_object('ok', false, 'code', 'not_found');
    end if;

    delete from "BillDetail"
    where "billId" = v_id
      and "shopId" = p_shop_id;

    update "Bill" set
      "billNumber" = v_number,
      "accountId"  = v_account_id,
      "billType"   = v_type,
      "billDate"   = v_date,
      "client"     = nullif(btrim(coalesce(p_client, '')), ''),
      "memo"       = nullif(btrim(coalesce(p_memo, '')), ''),
      "updatedAt"  = now()
    where id = v_id
      and "shopId" = p_shop_id;
  end if;

  for v_line, v_ord in
    select value, ordinality
    from jsonb_array_elements(p_details) with ordinality
  loop
    v_free := coalesce(nullif(v_line ->> 'free', '')::numeric, 0);
    v_billable_qty := greatest(
      coalesce(nullif(v_line ->> 'qty', '')::numeric, 0) - v_free,
      0
    );

    v_line_amount := round(
      v_billable_qty * coalesce(nullif(v_line ->> 'rate', '')::numeric, 0), 2);
    v_line_vat := round(
      v_line_amount * coalesce(nullif(v_line ->> 'vat', '')::numeric, 0) / 100, 2);
    v_line_discount := round(
      (v_line_amount + v_line_vat)
      * coalesce(nullif(v_line ->> 'discount', '')::numeric, 0) / 100, 2);

    insert into "BillDetail"
      (id, "shopId", "billId", "itemName", pack, qty, "totalUnits", batch,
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
       v_free::integer,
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
  v_bill_amount := round(v_total + v_vat - v_discount, 2);

  select coalesce(round(sum(bpd."amountPaid"), 2), 0)
  into v_paid_before
  from "BillPaymentDetail" bpd
  where bpd."billId" = v_id
    and bpd."shopId" = p_shop_id;

  v_balance := round(v_bill_amount - v_paid_before - v_amount_paid, 2);
  v_paid := v_balance <= 0;

  if v_paid then
    v_balance := 0;
  end if;

  if v_amount_paid > 0 then
    v_payment_id := gen_random_uuid()::text;

    insert into "BillPayment"
      (id, "shopId", "payeeId", amount, "payMethod", credit,
       "creditAmount", memo, "paymentDate", "receiptNo", "updatedAt")
    values
      (v_payment_id, p_shop_id, v_account_id, v_amount_paid, 1, false,
       0, nullif(btrim(coalesce(p_memo, '')), ''), v_date,
       nullif(btrim(coalesce(p_receipt_no, '')), ''), now());

    insert into "BillPaymentDetail"
      (id, "shopId", "billPaymentId", "billId", "billNumber",
       "amountPaid", "billBalance")
    values
      (gen_random_uuid()::text, p_shop_id, v_payment_id, v_id, v_number,
       v_amount_paid, v_balance);
  end if;

  -- Keep earlier receipts pointing at the bill's current number.
  update "BillPaymentDetail"
  set "billNumber" = v_number
  where "billId" = v_id
    and "shopId" = p_shop_id;

  update "Bill" set
    "totalAmount"    = v_total,
    "vatAmount"      = v_vat,
    "discountAmount" = v_discount,
    "billAmount"     = v_bill_amount,
    "balance"        = v_balance,
    "paid"           = v_paid,
    "updatedAt"      = now()
  where id = v_id
    and "shopId" = p_shop_id;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);

  return jsonb_build_object(
    'ok', true,
    'id', v_id,
    'bill_number', v_number,
    'bill_amount', v_bill_amount,
    'balance', v_balance
  );
end;
$$;

create or replace function hb_bill_delete(p_shop_id text, p_id text)
returns jsonb
language plpgsql
as $$
declare
  v_account_id text;
begin
  select b."accountId" into v_account_id
  from "Bill" b
  where b.id = p_id
    and b."shopId" = p_shop_id;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  delete from "BillPaymentDetail"
  where "billId" = p_id
    and "shopId" = p_shop_id;

  -- Remove payments that no longer pay anything.
  delete from "BillPayment" bp
  where bp."shopId" = p_shop_id
    and bp."payeeId" = v_account_id
    and not exists (
      select 1 from "BillPaymentDetail" bpd where bpd."billPaymentId" = bp.id
    );

  delete from "Bill"
  where id = p_id
    and "shopId" = p_shop_id;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);

  return jsonb_build_object('ok', true);
end;
$$;
