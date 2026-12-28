-- Update hb_items_list to return full columns for items page display
-- Medicine rows include defaultGroupId and manufacturer
DROP FUNCTION IF EXISTS hb_items_list(text, text, boolean);
CREATE FUNCTION hb_items_list(p_shop_id text, p_search text default '', p_my_only boolean default false)
RETURNS TABLE (
  id          text,
  name        text,
  pack        text,
  location    text,
  manufacturer text,
  description text,
  group_id    text,
  group_name  text,
  group_names text,
  updated_at  timestamp,
  barcode     text,
  reorder_level numeric,
  source      text,
  medicine_id integer,
  salt        text,
  price       double precision
) LANGUAGE plpgsql AS $$
DECLARE
  v_search boolean := length(trim(p_search)) >= 3;
BEGIN
  RETURN QUERY
  SELECT * FROM (
    SELECT i.id, i.name, i.pack, i.location, i.manufacturer, i.description,
           i."groupId", g.name AS group_name,
           coalesce(
             (SELECT string_agg(gg.name, ', ' ORDER BY gg.name)
              FROM "GroupDetail" gd
              JOIN "Group" gg ON gg.id = gd."groupId"
              WHERE gd."entityId" = i.id AND gd."shopId" = i."shopId" AND gd.domain = 'ITEM'),
             g.name
           ) AS group_names,
           i."updatedAt",
           i.barcode, i."reorderLevel",
           'item'::text AS source, i."medicineId" AS medicine_id, m.salt, m.price
    FROM "Item" i
    LEFT JOIN "Group" g ON g.id = i."groupId"
    LEFT JOIN "Medicine" m ON m.id = i."medicineId"
    WHERE i."shopId" = p_shop_id
      AND (NOT v_search OR lower(i.name) LIKE '%' || lower(p_search) || '%'
           OR (m.salt IS NOT NULL AND lower(m.salt) LIKE '%' || lower(p_search) || '%')
           OR coalesce(lower(i.manufacturer), '') LIKE '%' || lower(p_search) || '%'
           OR coalesce(lower(g.name), '') LIKE '%' || lower(p_search) || '%'
           OR coalesce(lower(i.barcode), '') LIKE '%' || lower(p_search) || '%')
      AND (NOT p_my_only OR EXISTS (
        SELECT 1 FROM "ItemStock" s WHERE s."itemId" = i.id AND s."shopId" = p_shop_id AND s.qty > 0
      ))
    UNION ALL
    SELECT null::text, med.name, med.pack, null::text, med.manufacturer, null::text,
           med."defaultGroupId", dg.name AS group_name,
           dg.name AS group_names,
           med."createdAt",
           null::text, null::numeric,
           'medicine'::text, med.id, med.salt, med.price
    FROM "Medicine" med
    LEFT JOIN "Group" dg ON dg.id = med."defaultGroupId"
    WHERE NOT p_my_only
      AND NOT EXISTS (
        SELECT 1 FROM "Item" it WHERE it."shopId" = p_shop_id AND lower(it.name) = lower(med.name)
      )
      AND (NOT v_search OR lower(med.name) LIKE '%' || lower(p_search) || '%'
           OR (med.salt IS NOT NULL AND lower(med.salt) LIKE '%' || lower(p_search) || '%')
           OR coalesce(lower(med.manufacturer), '') LIKE '%' || lower(p_search) || '%')
      AND NOT med."isDiscontinued"
  ) sub
  ORDER BY
    CASE WHEN sub.source = 'item' THEN 0 ELSE 1 END,
    sub.name ASC
  LIMIT 50;
END;
$$;

-- Add p_medicine_id parameter to hb_item_save for cloning medicines to shop items
CREATE OR REPLACE FUNCTION hb_item_save(
  p_shop_id      text,
  p_id           text,
  p_name         text,
  p_pack         text,
  p_location     text,
  p_manufacturer text,
  p_description  text,
  p_group_ids    jsonb,
  p_barcode      text default null,
  p_reorder_level numeric default null,
  p_medicine_id  integer default null
)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_id       text := nullif(btrim(coalesce(p_id, '')), '');
  v_name     text := btrim(coalesce(p_name, ''));
  v_barcode  text := nullif(btrim(coalesce(p_barcode, '')), '');
  v_primary_group text;
  v_gid      text;
BEGIN
  IF v_name = '' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'name_required');
  END IF;

  IF v_barcode IS NOT NULL AND EXISTS (
    SELECT 1 FROM "Item" i
    WHERE i."shopId" = p_shop_id AND i.barcode = v_barcode AND i.id IS DISTINCT FROM v_id
  ) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'duplicate_barcode');
  END IF;

  SELECT g.id INTO v_primary_group
  FROM jsonb_array_elements_text(coalesce(p_group_ids, '[]'::jsonb)) AS gid
  JOIN "Group" g ON g.id = gid AND g.domain = 'ITEM'
    AND (g."shopId" = p_shop_id OR (g."isSystem" AND g."shopId" IS NULL))
  LIMIT 1;

  IF v_id IS NULL THEN
    INSERT INTO "Item"
      (id, "shopId", name, pack, location, manufacturer, description, "groupId", barcode, "reorderLevel", "medicineId", "updatedAt")
    VALUES
      (gen_random_uuid()::text, p_shop_id, v_name,
       nullif(btrim(coalesce(p_pack, '')), ''),
       nullif(btrim(coalesce(p_location, '')), ''),
       nullif(btrim(coalesce(p_manufacturer, '')), ''),
       nullif(btrim(coalesce(p_description, '')), ''),
       v_primary_group, v_barcode, greatest(p_reorder_level, 0), p_medicine_id, now())
    RETURNING id INTO v_id;
  ELSE
    UPDATE "Item" SET
      name           = v_name,
      pack           = nullif(btrim(coalesce(p_pack, '')), ''),
      location       = nullif(btrim(coalesce(p_location, '')), ''),
      manufacturer   = nullif(btrim(coalesce(p_manufacturer, '')), ''),
      description    = nullif(btrim(coalesce(p_description, '')), ''),
      "groupId"      = v_primary_group,
      barcode        = v_barcode,
      "reorderLevel" = greatest(p_reorder_level, 0),
      "updatedAt"    = now()
    WHERE id = v_id AND "shopId" = p_shop_id;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'code', 'not_found');
    END IF;
  END IF;

  DELETE FROM "GroupDetail"
  WHERE "shopId" = p_shop_id AND "entityId" = v_id AND domain = 'ITEM';

  INSERT INTO "GroupDetail" (id, "shopId", "groupId", "entityId", domain, "updatedAt")
  SELECT gen_random_uuid()::text, p_shop_id, g.id, v_id, 'ITEM'::"EntityDomain", now()
  FROM jsonb_array_elements_text(coalesce(p_group_ids, '[]'::jsonb)) AS gid
  JOIN "Group" g ON g.id = gid AND g.domain = 'ITEM'
    AND (g."shopId" = p_shop_id OR (g."isSystem" AND g."shopId" IS NULL));

  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;
