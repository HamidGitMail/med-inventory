-- Item movement history (legacy ItemHistory): purchases and sales of one item.
-- Manual bills/invoices never touch stock, so they are excluded as in stock posting.

create or replace function hb_item_history(p_shop_id text, p_item_name text)
returns table(
  move_date timestamp, move_type text, reference text, party text,
  qty numeric, units integer, batch text, amount numeric
) language sql stable as $$
  select s.* from (
    select b."billDate", 'Purchase'::text, b."billNumber"::text,
           coalesce(nullif(b.client, ''), concat_ws(' ', a."firstName", a."lastName"))::text,
           bd.qty, bd."totalUnits", bd.batch, bd.amount
    from "BillDetail" bd
    join "Bill" b on b.id = bd."billId" and b."shopId" = bd."shopId"
    left join "Account" a on a.id = b."accountId"
    where bd."shopId" = p_shop_id
      and lower(bd."itemName") = lower(p_item_name)
      and b."billType" <> 3
    union all
    select i."invoiceDate", 'Sale'::text, i."invoiceNumber"::text,
           coalesce(nullif(i.client, ''), concat_ws(' ', a."firstName", a."lastName"))::text,
           -1 * id.qty, -1 * id."totalUnits", id.batch, id.amount
    from "InvoiceDetail" id
    join "Invoice" i on i.id = id."invoiceId" and i."shopId" = id."shopId"
    left join "Account" a on a.id = i."accountId"
    where id."shopId" = p_shop_id
      and lower(id."itemName") = lower(p_item_name)
      and i."invoiceType" <> 3
  ) s
  order by 1 desc;
$$;
