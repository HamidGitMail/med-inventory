-- Date-range filters on the document lists, matching the legacy Filter screen
-- options (Today, This week, Last month, ...). A null bound means open-ended;
-- both bounds are inclusive. Added as trailing parameters so existing callers
-- keep working, with the old 3-argument signatures dropped to avoid overload
-- ambiguity.

drop function if exists hb_invoices_list(text, text, text);
drop function if exists hb_bills_list(text, text, text);
drop function if exists hb_payments_list(text, text, text);

create or replace function hb_invoices_list(
  p_shop_id text, p_filter text default 'all', p_search text default '',
  p_from date default null, p_to date default null
)
returns table(
  id text, invoice_number integer, invoice_type integer, invoice_date timestamp, account_id text, account_code text, account_name text,
  total_amount numeric, vat_amount numeric, discount_amount numeric, invoice_amount numeric, paid_amount numeric, balance numeric, paid boolean, memo text, client text, detail_count integer
) language sql stable as $$
  select
    i."id", i."invoiceNumber", i."invoiceType", i."invoiceDate", i."accountId", a."code",
    coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code") as account_name,
    i."totalAmount", i."vatAmount", i."discountAmount", i."invoiceAmount",
    coalesce((select round(sum(pd."amountPaid"),2) from "PaymentDetail" pd where pd."invoiceId"=i."id" and pd."shopId"=i."shopId"),0) as paid_amount,
    i."balance", i."paid", i."memo", i."client",
    (select count(*)::integer from "InvoiceDetail" d where d."invoiceId"=i."id")
  from "Invoice" i
  join "Account" a on a."id"=i."accountId"
  where i."shopId"=p_shop_id
    and i."invoiceNumber" > 0
    and (coalesce(p_filter,'all')='all' or (p_filter='paid' and i."paid") or (p_filter='unpaid' and not i."paid"))
    and (coalesce(p_search,'')='' or cast(i."invoiceNumber" as text) ilike '%'||p_search||'%' or coalesce(i."memo",'') ilike '%'||p_search||'%' or coalesce(i."client",'') ilike '%'||p_search||'%' or a."code" ilike '%'||p_search||'%' or coalesce(a."firstName",'') ilike '%'||p_search||'%' or coalesce(a."lastName",'') ilike '%'||p_search||'%' or coalesce(a."parent",'') ilike '%'||p_search||'%')
    and (p_from is null or i."invoiceDate"::date >= p_from)
    and (p_to is null or i."invoiceDate"::date <= p_to)
  order by i."invoiceNumber" desc;
$$;

create or replace function hb_bills_list(
  p_shop_id text, p_filter text default 'all', p_search text default '',
  p_from date default null, p_to date default null
)
returns table(
  id text, bill_number text, bill_type integer, bill_date timestamp, account_id text, account_code text, account_name text,
  total_amount numeric, vat_amount numeric, discount_amount numeric, bill_amount numeric, paid_amount numeric, balance numeric, paid boolean, memo text, client text, detail_count integer
) language sql stable as $$
  select
    b."id", b."billNumber", b."billType", b."billDate", b."accountId", a."code",
    coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code") as account_name,
    b."totalAmount", b."vatAmount", b."discountAmount", b."billAmount",
    coalesce((select round(sum(bpd."amountPaid"),2) from "BillPaymentDetail" bpd where bpd."billId"=b."id" and bpd."shopId"=b."shopId"),0) as paid_amount,
    b."balance", b."paid", b."memo", b."client",
    (select count(*)::integer from "BillDetail" d where d."billId"=b."id")
  from "Bill" b
  join "Account" a on a."id"=b."accountId"
  where b."shopId"=p_shop_id
    and b."billNumber" <> b."accountId"
    and (coalesce(p_filter,'all')='all' or (p_filter='paid' and b."paid") or (p_filter='unpaid' and not b."paid"))
    and (coalesce(p_search,'')='' or b."billNumber" ilike '%'||p_search||'%' or coalesce(b."memo",'') ilike '%'||p_search||'%' or coalesce(b."client",'') ilike '%'||p_search||'%' or a."code" ilike '%'||p_search||'%' or coalesce(a."firstName",'') ilike '%'||p_search||'%' or coalesce(a."lastName",'') ilike '%'||p_search||'%' or coalesce(a."parent",'') ilike '%'||p_search||'%')
    and (p_from is null or b."billDate"::date >= p_from)
    and (p_to is null or b."billDate"::date <= p_to)
  order by b."billDate" desc, b."billNumber" desc;
$$;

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
    and (p_from is null or p."paymentDate"::date >= p_from)
    and (p_to is null or p."paymentDate"::date <= p_to)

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
    and (p_from is null or bp."paymentDate"::date >= p_from)
    and (p_to is null or bp."paymentDate"::date <= p_to)

  order by 11 desc, 1;
$$;
