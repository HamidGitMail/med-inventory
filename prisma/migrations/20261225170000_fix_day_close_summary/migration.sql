-- Fix day close: payMethod=0 matched nothing; use NOT IN (2,3) like reports.
-- Exclude credit note internal rows (CN:, DCN:, CN-RET:, DCN-CR:).

CREATE OR REPLACE FUNCTION hb_day_closure_summary(p_shop_id text, p_date date)
RETURNS TABLE (
  cash_received numeric, cash_paid numeric, expenses numeric,
  net_cash numeric, is_closed boolean, counted_cash numeric,
  variance numeric, closure_note text
)
LANGUAGE sql STABLE AS $$
  WITH receipts AS (
    SELECT coalesce(sum(p.amount), 0) AS total
    FROM "Payment" p
    WHERE p."shopId" = p_shop_id AND p."paymentDate"::date = p_date
      AND p."payMethod" NOT IN (2, 3)
      AND coalesce(p."receiptNo",'') NOT LIKE 'CN:%'
      AND coalesce(p."receiptNo",'') NOT LIKE 'CN-RET:%'
  ),
  payouts AS (
    SELECT coalesce(sum(bp.amount), 0) AS total
    FROM "BillPayment" bp
    WHERE bp."shopId" = p_shop_id AND bp."paymentDate"::date = p_date
      AND bp."payMethod" NOT IN (2, 3)
      AND coalesce(bp."receiptNo",'') NOT LIKE 'DCN:%'
      AND coalesce(bp."receiptNo",'') NOT LIKE 'DCN-CR:%'
  ),
  exp AS (
    SELECT coalesce(sum(e.amount), 0) AS total
    FROM "ExpenseLog" e
    WHERE e."shopId" = p_shop_id AND e."entryDate"::date = p_date
  ),
  closure AS (
    SELECT dc."countedCash", dc.variance, dc.note
    FROM "DayClosure" dc
    WHERE dc."shopId" = p_shop_id AND dc."closureDate" = p_date
  )
  SELECT r.total, po.total, ex.total,
         r.total - po.total - ex.total,
         EXISTS(SELECT 1 FROM closure),
         cl."countedCash", cl.variance, cl.note
  FROM receipts r, payouts po, exp ex
  LEFT JOIN closure cl ON true;
$$;
