-- Expiry and low-stock alerts, and the stock check run before an invoice is saved.

create or replace function hb_stock_alerts(
  p_shop_id text,
  p_expiry_days integer default 30,
  p_low_threshold numeric default 0
)
returns table (
  kind text, item_id text, item_name text, batch text, qty numeric, units integer,
  exp_date timestamp, days_left integer, threshold numeric
)
language sql stable as $$
  with stock_rows as (
    select i.id as item_id, i.name as item_name, s.batch, s.qty,
           coalesce(s.units, 0)::integer as units, s."expDate" as exp_date
    from "ItemStock" s
    join "Item" i on i.id = s."itemId" and i."shopId" = s."shopId"
    where s."shopId" = p_shop_id
      and (s.qty > 0 or coalesce(s.units, 0) > 0)
  ),
  dated as (
    select 'EXPIRED'::text as kind, r.item_id, r.item_name, r.batch, r.qty, r.units, r.exp_date,
           (r.exp_date::date - current_date)::integer as days_left, null::numeric as threshold
    from stock_rows r
    where r.exp_date is not null and r.exp_date::date < current_date
    union all
    select 'NEAR_EXPIRY', r.item_id, r.item_name, r.batch, r.qty, r.units, r.exp_date,
           (r.exp_date::date - current_date)::integer, null::numeric
    from stock_rows r
    where r.exp_date is not null
      and r.exp_date::date >= current_date
      and r.exp_date::date <= current_date + coalesce(p_expiry_days, 30)
  ),
  totals as (
    select i.id as item_id, i.name as item_name, i."reorderLevel" as reorder_level,
           coalesce(sum(s.qty), 0) as total_qty, count(s.id) as stock_rows
    from "Item" i
    left join "ItemStock" s on s."itemId" = i.id and s."shopId" = i."shopId"
    where i."shopId" = p_shop_id
    group by i.id, i.name, i."reorderLevel"
  ),
  low as (
    select 'LOW_STOCK'::text, t.item_id, t.item_name, null::text, t.total_qty, null::integer,
           null::timestamp, null::integer, coalesce(t.reorder_level, p_low_threshold)
    from totals t
    where (t.reorder_level is not null or coalesce(p_low_threshold, 0) > 0)
      and (t.stock_rows > 0 or t.reorder_level is not null)
      and t.total_qty <= coalesce(t.reorder_level, p_low_threshold)
  )
  select * from dated
  union all
  select * from low
  order by 1, 3;
$$;

create or replace function hb_invoice_stock_check(p_shop_id text, p_invoice_id text, p_lines jsonb)
returns table (
  item_name text, batch text, need_qty numeric, have_qty numeric,
  need_units integer, have_units integer, exp_date timestamp, expired boolean
)
language sql stable as $$
  with need as (
    select min(btrim(l->>'itemName')) as item_name,
           lower(btrim(l->>'itemName')) as item_key,
           nullif(btrim(coalesce(l->>'batch', '')), '') as batch,
           sum(coalesce(nullif(btrim(coalesce(l->>'qty', '')), '')::numeric, 0)) as qty,
           sum(coalesce(nullif(btrim(coalesce(l->>'totalUnits', '')), '')::integer, 0)) as units
    from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) as l
    where btrim(coalesce(l->>'itemName', '')) <> ''
    group by 2, 3
  ),
  returned as (
    select lower(btrim(d."itemName")) as item_key,
           nullif(btrim(coalesce(d.batch, '')), '') as batch,
           sum(d.qty) as qty,
           sum(coalesce(d."totalUnits", 0)) as units
    from "InvoiceDetail" d
    where d."shopId" = p_shop_id and d."invoiceId" = p_invoice_id
    group by 1, 2
  ),
  have as (
    select lower(i.name) as item_key,
           nullif(btrim(coalesce(s.batch, '')), '') as batch,
           sum(s.qty) as qty,
           sum(coalesce(s.units, 0)) as units,
           min(s."expDate") as exp_date
    from "ItemStock" s
    join "Item" i on i.id = s."itemId" and i."shopId" = s."shopId"
    where s."shopId" = p_shop_id
    group by 1, 2
  ),
  checked as (
    select n.item_name, n.batch, n.qty as need_qty,
           coalesce(h.qty, 0) + coalesce(r.qty, 0) as have_qty,
           n.units::integer as need_units,
           (coalesce(h.units, 0) + coalesce(r.units, 0))::integer as have_units,
           h.exp_date,
           (h.exp_date is not null and h.exp_date::date < current_date and n.qty > 0) as expired
    from need n
    left join have h on h.item_key = n.item_key and h.batch is not distinct from n.batch
    left join returned r on r.item_key = n.item_key and r.batch is not distinct from n.batch
  )
  select * from checked
  where have_qty < need_qty or have_units < need_units or expired;
$$;
