-- Reports filtered by date range (legacy Filter / FilterType: Today, This week,
-- Last month, ...). A null bound means open-ended; both bounds are inclusive.

drop function if exists hb_report_sales(text);
drop function if exists hb_report_purchases(text);
drop function if exists hb_report_payments(text);
drop function if exists hb_report_expenses(text);

create or replace function hb_report_sales(p_shop_id text, p_from date default null, p_to date default null)
returns table(invoice_count integer, paid_count integer, unpaid_count integer, total_amount numeric, total_vat numeric, total_discount numeric, invoice_amount numeric, balance numeric)
language sql stable as $$
  select count(*)::int, count(*) filter (where i.paid)::int, count(*) filter (where not i.paid)::int,
    coalesce(round(sum(i."totalAmount"), 2), 0), coalesce(round(sum(i."vatAmount"), 2), 0),
    coalesce(round(sum(i."discountAmount"), 2), 0), coalesce(round(sum(i."invoiceAmount"), 2), 0),
    coalesce(round(sum(i.balance), 2), 0)
  from "Invoice" i
  where i."shopId" = p_shop_id and i."invoiceNumber" > 0
    and (p_from is null or i."invoiceDate"::date >= p_from)
    and (p_to is null or i."invoiceDate"::date <= p_to);
$$;

create or replace function hb_report_purchases(p_shop_id text, p_from date default null, p_to date default null)
returns table(bill_count integer, paid_count integer, unpaid_count integer, total_amount numeric, total_vat numeric, total_discount numeric, bill_amount numeric, balance numeric)
language sql stable as $$
  select count(*)::int, count(*) filter (where b.paid)::int, count(*) filter (where not b.paid)::int,
    coalesce(round(sum(b."totalAmount"), 2), 0), coalesce(round(sum(b."vatAmount"), 2), 0),
    coalesce(round(sum(b."discountAmount"), 2), 0), coalesce(round(sum(b."billAmount"), 2), 0),
    coalesce(round(sum(b.balance), 2), 0)
  from "Bill" b
  where b."shopId" = p_shop_id and b."billNumber" <> b."accountId"
    and (p_from is null or b."billDate"::date >= p_from)
    and (p_to is null or b."billDate"::date <= p_to);
$$;

create or replace function hb_report_payments(p_shop_id text, p_from date default null, p_to date default null)
returns table (
  customer_count integer, customer_cash numeric, customer_retainer_applied numeric,
  customer_refunded numeric, customer_retainer_created numeric,
  distributor_count integer, distributor_cash numeric, distributor_credit_applied numeric,
  distributor_refunded numeric, distributor_credit_created numeric
)
language sql stable as $$
  select
    (select count(*)::integer from "Payment" p where p."shopId" = p_shop_id and p."payMethod" not in (2, 3)
       and (p_from is null or p."paymentDate"::date >= p_from) and (p_to is null or p."paymentDate"::date <= p_to)),
    (select coalesce(round(sum(p.amount), 2), 0) from "Payment" p where p."shopId" = p_shop_id and p."payMethod" not in (2, 3)
       and (p_from is null or p."paymentDate"::date >= p_from) and (p_to is null or p."paymentDate"::date <= p_to)),
    (select coalesce(round(sum(p.amount), 2), 0) from "Payment" p where p."shopId" = p_shop_id and p."payMethod" = 2
       and (p_from is null or p."paymentDate"::date >= p_from) and (p_to is null or p."paymentDate"::date <= p_to)),
    (select coalesce(round(sum(p.amount), 2), 0) from "Payment" p where p."shopId" = p_shop_id and p."payMethod" = 3
       and (p_from is null or p."paymentDate"::date >= p_from) and (p_to is null or p."paymentDate"::date <= p_to)),
    (select coalesce(round(sum(p."retainerAmount"), 2), 0) from "Payment" p where p."shopId" = p_shop_id
       and (p_from is null or p."paymentDate"::date >= p_from) and (p_to is null or p."paymentDate"::date <= p_to)),
    (select count(*)::integer from "BillPayment" p where p."shopId" = p_shop_id and p."payMethod" not in (2, 3)
       and (p_from is null or p."paymentDate"::date >= p_from) and (p_to is null or p."paymentDate"::date <= p_to)),
    (select coalesce(round(sum(p.amount), 2), 0) from "BillPayment" p where p."shopId" = p_shop_id and p."payMethod" not in (2, 3)
       and (p_from is null or p."paymentDate"::date >= p_from) and (p_to is null or p."paymentDate"::date <= p_to)),
    (select coalesce(round(sum(p.amount), 2), 0) from "BillPayment" p where p."shopId" = p_shop_id and p."payMethod" = 2
       and (p_from is null or p."paymentDate"::date >= p_from) and (p_to is null or p."paymentDate"::date <= p_to)),
    (select coalesce(round(sum(p.amount), 2), 0) from "BillPayment" p where p."shopId" = p_shop_id and p."payMethod" = 3
       and (p_from is null or p."paymentDate"::date >= p_from) and (p_to is null or p."paymentDate"::date <= p_to)),
    (select coalesce(round(sum(p."creditAmount"), 2), 0) from "BillPayment" p where p."shopId" = p_shop_id
       and (p_from is null or p."paymentDate"::date >= p_from) and (p_to is null or p."paymentDate"::date <= p_to));
$$;

create or replace function hb_report_expenses(p_shop_id text, p_from date default null, p_to date default null)
returns table (log_count integer, total_amount numeric)
language sql stable as $$
  select count(*)::integer, coalesce(round(sum(l.amount), 2), 0)
  from "ExpenseLog" l
  where l."shopId" = p_shop_id
    and (p_from is null or l."entryDate"::date >= p_from)
    and (p_to is null or l."entryDate"::date <= p_to);
$$;
