-- Purchase cost now includes GST: rate * (1 + vat/100).
-- This makes the 5% profit guard and all reports compare like-for-like
-- (tax-inclusive purchase cost vs tax-exclusive selling rate).

create or replace function hb_item_last_cost(p_shop_id text, p_item_name text, p_batch text)
returns numeric
language sql stable as $$
  select coalesce((
    select round(bd.rate * (1 + coalesce(bd.vat, 0) / 100), 2)
    from "BillDetail" bd
    join "Bill" b on b.id = bd."billId" and b."shopId" = bd."shopId"
    where bd."shopId" = p_shop_id
      and lower(btrim(bd."itemName")) = lower(btrim(p_item_name))
      and bd.batch is not distinct from nullif(btrim(coalesce(p_batch, '')), '')
      and bd.rate is not null
    order by b."billDate" desc, b."updatedAt" desc
    limit 1
  ), 0);
$$;
