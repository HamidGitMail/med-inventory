-- Add credit_source and reversal_of back to hb_payments_list return type.

drop function if exists hb_payments_list(text, text, text, date, date);

create or replace function hb_payments_list(
  p_shop_id text,
  p_kind    text default 'customer',
  p_search  text default '',
  p_from    date default null,
  p_to      date default null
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
  detail_count integer,
  created_at   timestamp,
  created_by   text,
  credit_source text,
  reversal_of   text
)
language sql
stable
as $$
  select
    p.id, 'customer'::text, p."receiptNo", p."payeeId", a."code",
    coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
    p."amount",
    coalesce((select round(sum(d."amountPaid"), 2) from "PaymentDetail" d where d."paymentId" = p.id), 0),
    round(p."amount" - coalesce((select sum(d."amountPaid") from "PaymentDetail" d where d."paymentId" = p.id), 0), 2),
    p."payMethod", p."paymentDate", p.memo,
    (select count(*)::integer from "PaymentDetail" d where d."paymentId" = p.id),
    p."createdAt", (select u."displayName" from "User" u where u.id = p."createdBy" limit 1),
    p."creditSource", p."reversalOfId"
  from "Payment" p
  join "Account" a on a.id = p."payeeId"
  where p."shopId" = p_shop_id
    and coalesce(p_kind, 'customer') = 'customer'
    and (coalesce(p_search, '') = '' or coalesce(p."receiptNo", '') ilike '%' || p_search || '%' or coalesce(p.memo, '') ilike '%' || p_search || '%' or a."code" ilike '%' || p_search || '%' or coalesce(a."firstName", '') ilike '%' || p_search || '%' or coalesce(a."lastName", '') ilike '%' || p_search || '%' or coalesce(a."parent", '') ilike '%' || p_search || '%')
    and (p_from is null or p."paymentDate"::date >= p_from)
    and (p_to is null or p."paymentDate"::date <= p_to)

  union all

  select
    bp.id, 'distributor'::text, bp."receiptNo", bp."payeeId", a."code",
    coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
    bp."amount",
    coalesce((select round(sum(d."amountPaid"), 2) from "BillPaymentDetail" d where d."billPaymentId" = bp.id), 0),
    round(bp."amount" - coalesce((select sum(d."amountPaid") from "BillPaymentDetail" d where d."billPaymentId" = bp.id), 0), 2),
    bp."payMethod", bp."paymentDate", bp.memo,
    (select count(*)::integer from "BillPaymentDetail" d where d."billPaymentId" = bp.id),
    bp."createdAt", (select u."displayName" from "User" u where u.id = bp."createdBy" limit 1),
    bp."creditSource", bp."reversalOfId"
  from "BillPayment" bp
  join "Account" a on a.id = bp."payeeId"
  where bp."shopId" = p_shop_id
    and coalesce(p_kind, 'customer') = 'distributor'
    and (coalesce(p_search, '') = '' or coalesce(bp."receiptNo", '') ilike '%' || p_search || '%' or coalesce(bp.memo, '') ilike '%' || p_search || '%' or a."code" ilike '%' || p_search || '%' or coalesce(a."firstName", '') ilike '%' || p_search || '%' or coalesce(a."lastName", '') ilike '%' || p_search || '%' or coalesce(a."parent", '') ilike '%' || p_search || '%')
    and (p_from is null or bp."paymentDate"::date >= p_from)
    and (p_to is null or bp."paymentDate"::date <= p_to)

  order by 11 desc, 1;
$$;
