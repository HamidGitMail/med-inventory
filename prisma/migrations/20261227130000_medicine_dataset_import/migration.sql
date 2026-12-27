-- Clear existing medicine data and add new columns for dataset import

-- Unlink items from medicines (old seed data being replaced)
UPDATE "Item" SET "medicineId" = NULL WHERE "medicineId" IS NOT NULL;

-- Clear medicine table safely (DELETE, not TRUNCATE CASCADE which wipes Item/ItemStock)
DELETE FROM "Medicine";
ALTER SEQUENCE "Medicine_id_seq" RESTART WITH 1;

-- Add new columns
ALTER TABLE "Medicine" ADD COLUMN IF NOT EXISTS "price" DOUBLE PRECISION;
ALTER TABLE "Medicine" ADD COLUMN IF NOT EXISTS "isDiscontinued" BOOLEAN NOT NULL DEFAULT false;

-- Enable trigram extension for fast LIKE searches on 254K rows
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Fast search index for medicine name
CREATE INDEX IF NOT EXISTS idx_medicine_name_trgm ON "Medicine" USING gin (name gin_trgm_ops);

-- Drop old function signature (return type changed)
DROP FUNCTION IF EXISTS hb_items_list(text, text, boolean);

-- Paginated items list: shop items first, top 50, search kicks in at 3+ chars
CREATE FUNCTION hb_items_list(p_shop_id text, p_search text default '', p_my_only boolean default false)
RETURNS TABLE (
  id          text,
  name        text,
  pack        text,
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
    SELECT i.id, i.name, i.pack,
           'item'::text AS source, i."medicineId" AS medicine_id, m.salt, m.price
    FROM "Item" i
    LEFT JOIN "Medicine" m ON m.id = i."medicineId"
    WHERE i."shopId" = p_shop_id
      AND (NOT v_search OR lower(i.name) LIKE '%' || lower(p_search) || '%'
           OR (m.salt IS NOT NULL AND lower(m.salt) LIKE '%' || lower(p_search) || '%'))
      AND (NOT p_my_only OR EXISTS (
        SELECT 1 FROM "ItemStock" s WHERE s."itemId" = i.id AND s."shopId" = p_shop_id AND s.qty > 0
      ))
    UNION ALL
    SELECT null::text, med.name, med.pack,
           'medicine'::text, med.id, med.salt, med.price
    FROM "Medicine" med
    WHERE NOT p_my_only
      AND NOT EXISTS (
        SELECT 1 FROM "Item" it WHERE it."shopId" = p_shop_id AND lower(it.name) = lower(med.name)
      )
      AND (NOT v_search OR lower(med.name) LIKE '%' || lower(p_search) || '%'
           OR (med.salt IS NOT NULL AND lower(med.salt) LIKE '%' || lower(p_search) || '%'))
      AND NOT med."isDiscontinued"
  ) sub
  ORDER BY
    CASE WHEN sub.source = 'item' THEN 0 ELSE 1 END,
    sub.name ASC
  LIMIT 50;
END;
$$;
