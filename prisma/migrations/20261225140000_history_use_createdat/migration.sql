-- Switch all history functions from date-only columns to "createdAt" timestamps.

-- ============================================================================
-- 1. hb_item_history: use "createdAt" for all branches
-- ============================================================================
drop function if exists hb_item_history(text, text);
drop function if exists hb_item_history(text, text, text);
create or replace function hb_item_history(p_shop_id text, p_item_name text, p_batch text default null)
returns table(
  move_date timestamp, move_type text, reference text, party text,
  qty numeric, units integer, batch text, amount numeric
) language sql stable as $$
  select s.* from (
    select b."createdAt", 'Purchase'::text, b."billNumber"::text,
           coalesce(nullif(b.client, ''), concat_ws(' ', a."firstName", a."lastName"))::text,
           bd.qty, bd."totalUnits", bd.batch, bd.amount
    from "BillDetail" bd
    join "Bill" b on b.id = bd."billId" and b."shopId" = bd."shopId"
    left join "Account" a on a.id = b."accountId"
    where bd."shopId" = p_shop_id
      and lower(bd."itemName") = lower(p_item_name)
      and b."billType" <> 3
      and (p_batch is null or bd.batch = p_batch)

    union all

    select i."createdAt", 'Sale'::text, i."invoiceNumber"::text,
           coalesce(nullif(i.client, ''), concat_ws(' ', a."firstName", a."lastName"))::text,
           -1 * id.qty, -1 * id."totalUnits", id.batch, id.amount
    from "InvoiceDetail" id
    join "Invoice" i on i.id = id."invoiceId" and i."shopId" = id."shopId"
    left join "Account" a on a.id = i."accountId"
    where id."shopId" = p_shop_id
      and lower(id."itemName") = lower(p_item_name)
      and i."invoiceType" <> 3
      and (p_batch is null or id.batch = p_batch)

    union all

    select cn."createdAt", 'Credit Note (Distributor)'::text, cn."creditNoteNumber"::text,
           concat_ws(' ', a."firstName", a."lastName")::text,
           -1 * d.qty, -1 * coalesce(d."totalUnits",0), d.batch, d.amount
    from "DistributorCreditNoteDetail" d
    join "DistributorCreditNote" cn on cn.id = d."noteId" and cn."shopId" = d."shopId"
    left join "Account" a on a.id = cn."accountId"
    where d."shopId" = p_shop_id
      and lower(d."itemName") = lower(p_item_name)
      and (p_batch is null or d.batch = p_batch)

    union all

    select cn."createdAt", 'Credit Note (Customer)'::text, cn."creditNoteNumber"::text,
           concat_ws(' ', a."firstName", a."lastName")::text,
           d.qty, coalesce(d."totalUnits",0), d.batch, d.amount
    from "CustomerCreditNoteDetail" d
    join "CustomerCreditNote" cn on cn.id = d."noteId" and cn."shopId" = d."shopId"
    left join "Account" a on a.id = cn."accountId"
    where d."shopId" = p_shop_id
      and lower(d."itemName") = lower(p_item_name)
      and (p_batch is null or d.batch = p_batch)

    union all

    select r."createdAt", 'Reconciliation'::text, ''::text, ''::text,
           case when r."isUp" then coalesce(r.qty,0) else -1 * coalesce(r.qty,0) end,
           null::integer, r.batch, coalesce(r.amount,0)
    from "StoreReconciliation" r
    where r."shopId" = p_shop_id
      and lower(r."itemName") = lower(p_item_name)
      and (p_batch is null or r.batch = p_batch)
  ) s
  order by 1, 2;
$$;

-- ============================================================================
-- 2. hb_customer_history: use "createdAt" for invoices, payments, credit notes
-- ============================================================================
create or replace function hb_customer_history(p_shop_id text, p_account_id text)
returns table(
  entry_date timestamp, entry_type text, reference text, debit numeric, credit numeric, balance numeric, memo text
) language sql stable as $$
  select s.d, s.t, s.r, s.dr, s.cr,
         sum(s.dr - s.cr) over (order by s.d, s.sk) as balance,
         s.m
  from (
    select a."createdAt" as d, 'Opening Balance'::text as t, ''::text as r,
           greatest(coalesce(a."openingBalance",0),0)::numeric as dr, 0::numeric as cr, ''::text as m, 0 as sk
    from "Account" a
    where a.id = p_account_id and a."shopId" = p_shop_id and a."isCustomer"
      and coalesce(a."openingBalance",0) <> 0

    union all

    select i."createdAt", 'Invoice'::text, i."invoiceNumber"::text,
           i."invoiceAmount", 0::numeric, coalesce(i.memo,''), 1
    from "Invoice" i
    where i."shopId" = p_shop_id and i."accountId" = p_account_id
      and i."invoiceNumber" > 0

    union all

    select p."createdAt", 'Payment'::text, coalesce(p."receiptNo",''),
           0::numeric, p.amount, coalesce(p.memo,''), 2
    from "Payment" p
    where p."shopId" = p_shop_id and p."payeeId" = p_account_id

    union all

    select cn."createdAt", 'Credit Note'::text, cn."creditNoteNumber"::text,
           0::numeric, cn."invoiceAmount", coalesce(cn.memo,''), 3
    from "CustomerCreditNote" cn
    where cn."shopId" = p_shop_id and cn."accountId" = p_account_id
  ) s
  order by s.d, s.sk;
$$;

-- ============================================================================
-- 3. hb_distributor_history: use "createdAt" for bills, payments, credit notes
-- ============================================================================
create or replace function hb_distributor_history(p_shop_id text, p_account_id text)
returns table(
  entry_date timestamp, entry_type text, reference text, debit numeric, credit numeric, balance numeric, memo text
) language sql stable as $$
  select s.d, s.t, s.r, s.dr, s.cr,
         sum(s.dr - s.cr) over (order by s.d, s.sk) as balance,
         s.m
  from (
    select a."createdAt" as d, 'Opening Balance'::text as t, ''::text as r,
           greatest(coalesce(a."openingBalance",0),0)::numeric as dr, 0::numeric as cr, ''::text as m, 0 as sk
    from "Account" a
    where a.id = p_account_id and a."shopId" = p_shop_id and not a."isCustomer"
      and coalesce(a."openingBalance",0) <> 0

    union all

    select b."createdAt", 'Bill'::text, b."billNumber",
           b."billAmount", 0::numeric, coalesce(b.memo,''), 1
    from "Bill" b
    where b."shopId" = p_shop_id and b."accountId" = p_account_id
      and b."billNumber" <> p_account_id

    union all

    select bp."createdAt", 'Payment'::text, coalesce(bp."receiptNo",''),
           0::numeric, bp.amount, coalesce(bp.memo,''), 2
    from "BillPayment" bp
    where bp."shopId" = p_shop_id and bp."payeeId" = p_account_id

    union all

    select cn."createdAt", 'Credit Note'::text, cn."creditNoteNumber"::text,
           0::numeric, cn."billAmount", coalesce(cn.memo,''), 3
    from "DistributorCreditNote" cn
    where cn."shopId" = p_shop_id and cn."accountId" = p_account_id
  ) s
  order by s.d, s.sk;
$$;
