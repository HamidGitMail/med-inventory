-- Fix hb_stock_reconcile: a SELECT ... INTO that finds no stock row sets every
-- target variable to NULL, wiping the `:= 0` defaults for v_old_qty/v_old_units.
-- v_delta then became NULL, so isUp/qty/totalUnits were inserted as NULL and the
-- StoreReconciliation not-null constraint failed on first-time stock creation.
create or replace function hb_stock_reconcile(
  p_shop_id text, p_item_id text, p_batch text, p_new_qty numeric, p_new_units integer
) returns jsonb
language plpgsql as $$
declare
  v_item_id text;
  v_batch text := nullif(btrim(coalesce(p_batch,'')), '');
  v_stock_id text;
  v_old_qty numeric := 0;
  v_old_units integer := 0;
  v_new_qty numeric := greatest(coalesce(p_new_qty,0),0);
  v_new_units integer := greatest(coalesce(p_new_units,0),0);
  v_delta numeric;
begin
  select i.id into v_item_id from "Item" i where i.id = p_item_id and i."shopId" = p_shop_id;
  if v_item_id is null then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;

  select s.id, s.qty, coalesce(s.units,0) into v_stock_id, v_old_qty, v_old_units
  from "ItemStock" s
  where s."shopId" = p_shop_id and s."itemId" = v_item_id
    and ((s.batch is null and v_batch is null) or s.batch = v_batch)
  limit 1;

  -- restore the intended defaults after a no-row SELECT INTO
  v_old_qty := coalesce(v_old_qty, 0);
  v_old_units := coalesce(v_old_units, 0);

  if v_stock_id is null then
    insert into "ItemStock"(id, "shopId", "itemId", batch, qty, units, "updatedAt")
    values (gen_random_uuid()::text, p_shop_id, v_item_id, v_batch, v_new_qty, v_new_units, now())
    returning id into v_stock_id;
  else
    update "ItemStock"
    set qty = v_new_qty, units = v_new_units, "updatedAt" = now()
    where id = v_stock_id and "shopId" = p_shop_id;
  end if;

  v_delta := v_new_qty - v_old_qty;
  insert into "StoreReconciliation"(id, "shopId", "isUp", "itemName", qty, "totalUnits", batch, amount, "updatedAt")
  select gen_random_uuid()::text, p_shop_id, v_delta >= 0,
         i.name, abs(v_delta), abs(v_new_units - v_old_units), v_batch, 0, now()
  from "Item" i where i.id = v_item_id;

  return jsonb_build_object('ok', true, 'id', v_stock_id, 'delta', v_delta);
end;
$$;
