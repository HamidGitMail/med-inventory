-- Backfill: correct line amounts on existing bills/invoices where free > 0.
-- Old formula: amount = qty * rate
-- New formula: amount = greatest(qty - free, 0) * rate

-- 1. Fix BillDetail rows
update "BillDetail"
set amount = round(greatest(qty - coalesce(free, 0), 0) * coalesce(rate, 0), 2)
where coalesce(free, 0) > 0
  and amount <> round(greatest(qty - coalesce(free, 0), 0) * coalesce(rate, 0), 2);

-- 2. Recalculate parent Bill totals from their detail rows
update "Bill" b
set "totalAmount"    = sub.total,
    "vatAmount"      = sub.vat,
    "discountAmount" = sub.disc,
    "billAmount"     = round(sub.total + sub.vat - sub.disc, 2),
    "updatedAt"      = now()
from (
  select d."billId", d."shopId",
         round(coalesce(sum(d.amount), 0), 2) as total,
         round(coalesce(sum(round(d.amount * coalesce(d.vat, 0) / 100, 2)), 0), 2) as vat,
         round(coalesce(sum(round(
           (d.amount + round(d.amount * coalesce(d.vat, 0) / 100, 2))
           * coalesce(d.discount, 0) / 100
         , 2)), 0), 2) as disc
  from "BillDetail" d
  where d."billId" in (
    select distinct bd."billId" from "BillDetail" bd where coalesce(bd.free, 0) > 0
  )
  group by d."billId", d."shopId"
) sub
where b.id = sub."billId" and b."shopId" = sub."shopId";

-- 3. Recalculate Bill balance = billAmount - paid
update "Bill" b
set balance = greatest(round(b."billAmount" - coalesce(paid_sub.paid, 0), 2), 0),
    paid    = round(b."billAmount" - coalesce(paid_sub.paid, 0), 2) <= 0,
    "updatedAt" = now()
from (
  select bpd."billId", bpd."shopId", round(sum(bpd."amountPaid"), 2) as paid
  from "BillPaymentDetail" bpd
  group by bpd."billId", bpd."shopId"
) paid_sub
where b.id = paid_sub."billId" and b."shopId" = paid_sub."shopId"
  and b.id in (select distinct bd."billId" from "BillDetail" bd where coalesce(bd.free, 0) > 0);

-- Bills with free lines but zero payments
update "Bill" b
set balance = b."billAmount",
    paid    = false,
    "updatedAt" = now()
where b.id in (select distinct bd."billId" from "BillDetail" bd where coalesce(bd.free, 0) > 0)
  and not exists (
    select 1 from "BillPaymentDetail" bpd where bpd."billId" = b.id and bpd."shopId" = b."shopId"
  );

-- 4. Fix InvoiceDetail rows
update "InvoiceDetail"
set amount = round(greatest(qty - coalesce(free, 0), 0) * coalesce(rate, 0), 2)
where coalesce(free, 0) > 0
  and amount <> round(greatest(qty - coalesce(free, 0), 0) * coalesce(rate, 0), 2);

-- 5. Recalculate parent Invoice totals from their detail rows
update "Invoice" i
set "totalAmount"    = sub.total,
    "vatAmount"      = sub.vat,
    "discountAmount" = sub.disc,
    "invoiceAmount"  = round(sub.total + sub.vat - sub.disc, 2),
    "updatedAt"      = now()
from (
  select d."invoiceId", d."shopId",
         round(coalesce(sum(d.amount), 0), 2) as total,
         round(coalesce(sum(round(d.amount * coalesce(d.vat, 0) / 100, 2)), 0), 2) as vat,
         round(coalesce(sum(round(
           (d.amount + round(d.amount * coalesce(d.vat, 0) / 100, 2))
           * coalesce(d.discount, 0) / 100
         , 2)), 0), 2) as disc
  from "InvoiceDetail" d
  where d."invoiceId" in (
    select distinct id2."invoiceId" from "InvoiceDetail" id2 where coalesce(id2.free, 0) > 0
  )
  group by d."invoiceId", d."shopId"
) sub
where i.id = sub."invoiceId" and i."shopId" = sub."shopId";

-- 6. Recalculate Invoice balance = invoiceAmount - paid
update "Invoice" i
set balance = greatest(round(i."invoiceAmount" - coalesce(paid_sub.paid, 0), 2), 0),
    paid    = round(i."invoiceAmount" - coalesce(paid_sub.paid, 0), 2) <= 0,
    "updatedAt" = now()
from (
  select pd."invoiceId", pd."shopId", round(sum(pd."amountPaid"), 2) as paid
  from "PaymentDetail" pd
  group by pd."invoiceId", pd."shopId"
) paid_sub
where i.id = paid_sub."invoiceId" and i."shopId" = paid_sub."shopId"
  and i.id in (select distinct id2."invoiceId" from "InvoiceDetail" id2 where coalesce(id2.free, 0) > 0);

-- Invoices with free lines but zero payments
update "Invoice" i
set balance = i."invoiceAmount",
    paid    = false,
    "updatedAt" = now()
where i.id in (select distinct id2."invoiceId" from "InvoiceDetail" id2 where coalesce(id2.free, 0) > 0)
  and not exists (
    select 1 from "PaymentDetail" pd where pd."invoiceId" = i.id and pd."shopId" = i."shopId"
  );

-- 7. Recalculate account balances for all affected accounts
do $$
declare v_rec record;
begin
  for v_rec in
    select distinct b."shopId", b."accountId"
    from "Bill" b
    where b.id in (select distinct bd."billId" from "BillDetail" bd where coalesce(bd.free, 0) > 0)
    union
    select distinct i."shopId", i."accountId"
    from "Invoice" i
    where i.id in (select distinct id2."invoiceId" from "InvoiceDetail" id2 where coalesce(id2.free, 0) > 0)
  loop
    perform hb_account_recalc_balance(v_rec."shopId", v_rec."accountId");
  end loop;
end $$;
