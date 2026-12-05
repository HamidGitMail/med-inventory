-- Payments report by method: retainer/credit applied (method 2) and refunds (method 3)
-- are not cash, so they are reported separately from cash received / paid out.

drop function if exists hb_report_payments(text);

create or replace function hb_report_payments(p_shop_id text)
returns table (
  customer_count integer, customer_cash numeric, customer_retainer_applied numeric,
  customer_refunded numeric, customer_retainer_created numeric,
  distributor_count integer, distributor_cash numeric, distributor_credit_applied numeric,
  distributor_refunded numeric, distributor_credit_created numeric
)
language sql stable as $$
  select
    (select count(*)::integer from "Payment" p where p."shopId" = p_shop_id and p."payMethod" not in (2, 3)),
    (select coalesce(round(sum(p.amount), 2), 0) from "Payment" p where p."shopId" = p_shop_id and p."payMethod" not in (2, 3)),
    (select coalesce(round(sum(p.amount), 2), 0) from "Payment" p where p."shopId" = p_shop_id and p."payMethod" = 2),
    (select coalesce(round(sum(p.amount), 2), 0) from "Payment" p where p."shopId" = p_shop_id and p."payMethod" = 3),
    (select coalesce(round(sum(p."retainerAmount"), 2), 0) from "Payment" p where p."shopId" = p_shop_id),
    (select count(*)::integer from "BillPayment" p where p."shopId" = p_shop_id and p."payMethod" not in (2, 3)),
    (select coalesce(round(sum(p.amount), 2), 0) from "BillPayment" p where p."shopId" = p_shop_id and p."payMethod" not in (2, 3)),
    (select coalesce(round(sum(p.amount), 2), 0) from "BillPayment" p where p."shopId" = p_shop_id and p."payMethod" = 2),
    (select coalesce(round(sum(p.amount), 2), 0) from "BillPayment" p where p."shopId" = p_shop_id and p."payMethod" = 3),
    (select coalesce(round(sum(p."creditAmount"), 2), 0) from "BillPayment" p where p."shopId" = p_shop_id);
$$;
