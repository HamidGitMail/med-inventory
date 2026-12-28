-- Fix hb_stock_reconcile: remove reference to non-existent "itemStockId" column
-- and fix the isUp value.

create or replace function hb_stock_reconcile(
  p_shop_id text, p_item_id text, p_batch text, p_new_qty numeric, p_new_units integer
) returns jsonb language plpgsql as $$
declare
  v_stock_id text;
  v_old_qty numeric;
  v_old_units integer;
  v_delta numeric;
  v_batch text := upper(nullif(btrim(coalesce(p_batch,'')), ''));
  v_new_qty numeric := greatest(coalesce(p_new_qty,0),0);
  v_new_units integer := greatest(coalesce(p_new_units,0),0);
begin
  select s.id, coalesce(s.qty,0), coalesce(s.units,0)
  into v_stock_id, v_old_qty, v_old_units
  from "ItemStock" s
  where s."shopId" = p_shop_id
    and s."itemId" = p_item_id
    and ((s.batch is null and v_batch is null) or s.batch = v_batch)
  order by s."updatedAt" desc limit 1;

  if v_stock_id is null then
    insert into "ItemStock"(id,"shopId","itemId",batch,qty,units,"updatedAt")
    values (gen_random_uuid()::text,p_shop_id,p_item_id,v_batch,v_new_qty,v_new_units,now())
    returning id into v_stock_id;
    v_old_qty := 0; v_old_units := 0;
  else
    update "ItemStock" set qty=v_new_qty, units=v_new_units, "updatedAt"=now()
    where id=v_stock_id and "shopId"=p_shop_id;
  end if;

  v_delta := v_new_qty - v_old_qty;
  if abs(v_delta) > 0 then
    insert into "StoreReconciliation"(id,"shopId","itemName",batch,qty,"totalUnits","isUp",amount,"createdAt","updatedAt")
    select gen_random_uuid()::text, p_shop_id,
         i.name, v_batch, abs(v_delta), abs(v_new_units - v_old_units), (v_delta > 0), 0, now(), now()
    from "Item" i where i.id = p_item_id;
  end if;

  return jsonb_build_object('ok', true, 'delta', v_delta);
end;
$$;
