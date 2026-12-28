-- 1. Medicine default group based on form
ALTER TABLE "Medicine" ADD COLUMN "defaultGroupId" text;
CREATE INDEX "Medicine_defaultGroupId_idx" ON "Medicine" ("defaultGroupId");

-- Map Medicine.form → system Group by name match
UPDATE "Medicine" m
SET "defaultGroupId" = g.id
FROM "Group" g
WHERE g."isSystem" = true AND g."shopId" IS NULL
  AND m.form IS NOT NULL AND m.form != ''
  AND g.domain = 'ITEM'
  AND (
    (m.form = 'Tablet'      AND g.name = 'Tablets')
    OR (m.form = 'Capsule'  AND g.name = 'Capsules')
    OR (m.form = 'Lozenge'  AND g.name = 'Lozenges')
    OR (m.form = 'Syrup'    AND g.name = 'Syrups')
    OR (m.form = 'Suspension' AND g.name = 'Suspensions')
    OR (m.form = 'Solution' AND g.name = 'Solutions')
    OR (m.form = 'Injection' AND g.name = 'Injections')
    OR (m.form = 'Infusion' AND g.name = 'Infusions')
    OR (m.form = 'Cream'    AND g.name = 'Creams')
    OR (m.form = 'Gel'      AND g.name = 'Gels')
    OR (m.form = 'Ointment' AND g.name = 'Ointments')
    OR (m.form = 'Lotion'   AND g.name = 'Lotions')
    OR (m.form = 'Powder'   AND g.name = 'Powders')
    OR (m.form = 'Spray'    AND g.name = 'Sprays')
    OR (m.form = 'Eye Drop' AND g.name = 'Eye Drops')
    OR (m.form = 'Ear Drop' AND g.name = 'Ear Drops')
    OR (m.form = 'Drops'    AND g.name = 'Oral Drops')
    OR (m.form = 'Inhaler'  AND g.name = 'Inhalers')
    OR (m.form = 'Rotacaps' AND g.name = 'Rotacaps')
    OR (m.form = 'Respules' AND g.name = 'Nebulizer Respules')
    OR (m.form = 'Patch'    AND g.name = 'First Aid')
    OR (m.form = 'Sachet'   AND g.name = 'Powders')
    OR (m.form = 'Granules' AND g.name = 'Powders')
    OR (m.form = 'Soap'     AND g.name = 'Personal Care')
    OR (m.form = 'Shampoo'  AND g.name = 'Personal Care')
    OR (m.form = 'Jelly'    AND g.name = 'Gels')
    OR (m.form = 'Gargle'   AND g.name = 'Solutions')
    OR (m.form = 'Mouthwash' AND g.name = 'Solutions')
    OR (m.form = 'Foam'     AND g.name = 'Topicals')
    OR (m.form = 'Paste'    AND g.name = 'Creams')
    OR (m.form = 'Oil'      AND g.name = 'Lotions')
    OR (m.form = 'Serum'    AND g.name = 'Solutions')
    OR (m.form = 'Suppository' AND g.name = 'Tablets')
  );

-- 2. Item multi-group: update hb_item_save to accept multiple group IDs
DROP FUNCTION IF EXISTS hb_item_save(text,text,text,text,text,text,text,text,text,numeric);
CREATE OR REPLACE FUNCTION hb_item_save(
  p_shop_id      text,
  p_id           text,
  p_name         text,
  p_pack         text,
  p_location     text,
  p_manufacturer text,
  p_description  text,
  p_group_ids    jsonb,     -- JSON array of group ID strings, e.g. '["id1","id2"]'
  p_barcode      text default null,
  p_reorder_level numeric default null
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

  -- Resolve the first valid ITEM-domain group as the primary groupId
  SELECT g.id INTO v_primary_group
  FROM jsonb_array_elements_text(coalesce(p_group_ids, '[]'::jsonb)) AS gid
  JOIN "Group" g ON g.id = gid AND g.domain = 'ITEM'
    AND (g."shopId" = p_shop_id OR (g."isSystem" AND g."shopId" IS NULL))
  LIMIT 1;

  IF v_id IS NULL THEN
    INSERT INTO "Item"
      (id, "shopId", name, pack, location, manufacturer, description, "groupId", barcode, "reorderLevel", "updatedAt")
    VALUES
      (gen_random_uuid()::text, p_shop_id, v_name,
       nullif(btrim(coalesce(p_pack, '')), ''),
       nullif(btrim(coalesce(p_location, '')), ''),
       nullif(btrim(coalesce(p_manufacturer, '')), ''),
       nullif(btrim(coalesce(p_description, '')), ''),
       v_primary_group, v_barcode, greatest(p_reorder_level, 0), now())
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

  -- Sync GroupDetail for multi-group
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

-- 3. Update hb_item_get to return group IDs from GroupDetail
DROP FUNCTION IF EXISTS hb_item_get(text, text);
CREATE OR REPLACE FUNCTION hb_item_get(p_shop_id text, p_id text)
RETURNS TABLE (
  id text, name text, pack text, location text, manufacturer text, description text,
  group_id text, group_name text, updated_at timestamp, barcode text, reorder_level numeric,
  group_ids text[]
) LANGUAGE sql STABLE AS $$
  SELECT
    i.id, i.name, i.pack, i.location, i.manufacturer, i.description,
    i."groupId", g.name, i."updatedAt", i.barcode, i."reorderLevel",
    ARRAY(
      SELECT gd."groupId" FROM "GroupDetail" gd
      WHERE gd."entityId" = i.id AND gd."shopId" = i."shopId" AND gd.domain = 'ITEM'
    )
  FROM "Item" i
  LEFT JOIN "Group" g ON g.id = i."groupId"
  WHERE i."shopId" = p_shop_id AND i.id = p_id
  LIMIT 1;
$$;

-- 4. Update hb_groups_list to accept optional search and domain filter
DROP FUNCTION IF EXISTS hb_groups_list(text);
CREATE OR REPLACE FUNCTION hb_groups_list(
  p_shop_id text,
  p_search text DEFAULT '',
  p_domain text DEFAULT ''
)
RETURNS TABLE (
  id            text,
  name          text,
  description   text,
  domain        text,
  item_count    integer,
  account_count integer,
  is_system     boolean
) LANGUAGE sql STABLE AS $$
  SELECT
    g.id, g.name, g.description, g.domain::text,
    (SELECT count(*)::integer FROM "GroupDetail" gd
      WHERE gd."groupId" = g.id AND gd."shopId" = p_shop_id AND gd.domain = 'ITEM')
    + (SELECT count(*)::integer FROM "Item" i
      WHERE i."groupId" = g.id AND i."shopId" = p_shop_id
        AND NOT EXISTS (SELECT 1 FROM "GroupDetail" gd2
          WHERE gd2."groupId" = g.id AND gd2."entityId" = i.id AND gd2."shopId" = p_shop_id AND gd2.domain = 'ITEM')),
    (SELECT count(*)::integer FROM "Account" a
      WHERE a."groupId" = g.id AND a."shopId" = p_shop_id),
    g."isSystem"
  FROM "Group" g
  WHERE (g."shopId" = p_shop_id OR (g."isSystem" AND g."shopId" IS NULL))
    AND (p_domain = '' OR g.domain::text = upper(p_domain))
    AND (p_search = '' OR g.name ILIKE '%' || p_search || '%'
         OR coalesce(g.description, '') ILIKE '%' || p_search || '%')
  ORDER BY g."isSystem" DESC, g.domain ASC, g.name ASC;
$$;

-- 5. Update hb_group_save to also accept global groups for validation
CREATE OR REPLACE FUNCTION hb_group_save(
  p_shop_id     text,
  p_id          text,
  p_name        text,
  p_description text,
  p_domain      text
)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_id      text := nullif(btrim(coalesce(p_id, '')), '');
  v_name    text := btrim(coalesce(p_name, ''));
  v_domain  "EntityDomain";
BEGIN
  IF v_name = '' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'name_required');
  END IF;

  IF upper(coalesce(p_domain, '')) NOT IN ('CUSTOMER', 'DISTRIBUTOR', 'ITEM') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'bad_domain');
  END IF;
  v_domain := upper(p_domain)::"EntityDomain";

  -- Block editing system groups
  IF v_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM "Group" WHERE id = v_id AND "isSystem" = true
  ) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'system_group');
  END IF;

  IF v_id IS NULL THEN
    INSERT INTO "Group" (id, "shopId", name, description, domain, "updatedAt")
    VALUES (gen_random_uuid()::text, p_shop_id, v_name,
            nullif(btrim(coalesce(p_description, '')), ''), v_domain, now())
    RETURNING id INTO v_id;
  ELSE
    UPDATE "Group" SET
      name = v_name,
      description = nullif(btrim(coalesce(p_description, '')), ''),
      domain = v_domain,
      "updatedAt" = now()
    WHERE id = v_id AND "shopId" = p_shop_id;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'code', 'not_found');
    END IF;
  END IF;

  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

-- 6. Restore correct hb_account_save with global group support
-- (The migration originally applied a wrong version; hotfixed by re-running the correct one)
DROP FUNCTION IF EXISTS hb_account_save(text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,text,text,text,text,numeric,text,text,text,integer,timestamp,text,boolean);
DROP FUNCTION IF EXISTS hb_account_save(text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,text,text,text,text,numeric,text,text,text,integer,date,text);
CREATE OR REPLACE FUNCTION hb_account_save(
  p_shop_id text, p_id text, p_type text, p_code text, p_salutation text,
  p_first_name text, p_middle_name text, p_last_name text, p_parent text,
  p_group_id text, p_status integer, p_phone text, p_mobile text, p_email text,
  p_website text, p_address1 text, p_city text, p_state text, p_zip text, p_memo text,
  p_opening_balance numeric default 0,
  p_license_number text default null, p_gst_tin text default null, p_cst text default null,
  p_credit_days integer default 0, p_opening_date date default null,
  p_state_code text default null
)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_id          text := nullif(btrim(coalesce(p_id, '')), '');
  v_type        text := upper(btrim(coalesce(p_type, '')));
  v_is_customer boolean;
  v_old_is_customer boolean;
  v_old_opening numeric := 0;
  v_available   numeric := 0;
  v_entity_type integer;
  v_first       text := btrim(coalesce(p_first_name, ''));
  v_last        text := btrim(coalesce(p_last_name, ''));
  v_code        text := btrim(coalesce(p_code, ''));
  v_group_id    text;
  v_domain      "EntityDomain";
  v_prefix      text;
  v_next        integer;
  v_guard       integer := 0;
  v_address_id  text;
  v_comm_id     text;
  v_opening     numeric := round(greatest(coalesce(p_opening_balance,0),0),2);
  v_credit_days integer := greatest(coalesce(p_credit_days, 0), 0);
  v_open_date   timestamp := p_opening_date::timestamp;
BEGIN
  IF v_first = '' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'name_required');
  END IF;
  IF v_type = 'CUSTOMER' THEN v_is_customer := true; v_entity_type := 0; v_prefix := 'C-'; v_domain := 'CUSTOMER';
  ELSIF v_type = 'DISTRIBUTOR' THEN v_is_customer := false; v_entity_type := 1; v_prefix := 'D-'; v_domain := 'DISTRIBUTOR';
  ELSE RETURN jsonb_build_object('ok', false, 'code', 'invalid_type');
  END IF;

  -- Allow both shop-scoped and global system groups
  v_group_id := nullif(btrim(coalesce(p_group_id, '')), '');
  IF v_group_id IS NOT NULL THEN
    SELECT g.id INTO v_group_id FROM "Group" g
    WHERE g.id = v_group_id AND g.domain = v_domain
      AND (g."shopId" = p_shop_id OR (g."isSystem" AND g."shopId" IS NULL));
  END IF;

  IF v_id IS NOT NULL THEN
    SELECT a."isCustomer", a."openingBalance"
      INTO v_old_is_customer, v_old_opening
      FROM "Account" a WHERE a."shopId" = p_shop_id AND a.id = v_id;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'not_found'); END IF;
    IF v_old_is_customer IS DISTINCT FROM v_is_customer THEN
      RETURN jsonb_build_object('ok', false, 'code', 'type_change');
    END IF;
    IF v_code <> '' AND EXISTS(
      SELECT 1 FROM "Account" x WHERE x."shopId" = p_shop_id AND lower(x.code) = lower(v_code) AND x.id <> v_id
    ) THEN
      RETURN jsonb_build_object('ok', false, 'code', 'duplicate_code');
    END IF;
    UPDATE "Account" SET
      code          = CASE WHEN v_code = '' THEN code ELSE v_code END,
      salutation    = nullif(btrim(p_salutation), ''),
      "firstName"   = v_first,
      "middleName"  = nullif(btrim(p_middle_name), ''),
      "lastName"    = v_last,
      parent        = nullif(btrim(p_parent), ''),
      "groupId"     = v_group_id,
      status        = p_status,
      website       = nullif(btrim(p_website), ''),
      memo          = nullif(btrim(p_memo), ''),
      "openingBalance" = v_opening,
      "licenseNumber"  = nullif(btrim(p_license_number), ''),
      "gstTinNumber"   = nullif(btrim(p_gst_tin), ''),
      "cstNumber"      = nullif(btrim(p_cst), ''),
      "creditDays"     = v_credit_days,
      "openingDate"    = v_open_date,
      "stateCode"      = nullif(btrim(p_state_code), ''),
      "updatedAt"      = now()
    WHERE "shopId" = p_shop_id AND id = v_id;
    IF v_opening IS DISTINCT FROM v_old_opening THEN
      v_available := v_opening - v_old_opening;
      IF v_is_customer THEN
        UPDATE "Account" SET "retainerAvailable" = greatest("retainerAvailable" + v_available, 0) WHERE "shopId" = p_shop_id AND id = v_id;
      ELSE
        UPDATE "Account" SET "creditAvailable" = greatest("creditAvailable" + v_available, 0) WHERE "shopId" = p_shop_id AND id = v_id;
      END IF;
    END IF;
  ELSE
    IF v_code = '' THEN
      LOOP
        SELECT coalesce(max(
          CASE WHEN code ~ ('^' || v_prefix || '[0-9]+$')
               THEN (regexp_replace(code, '^' || v_prefix, ''))::int ELSE 0 END
        ), 999) + 1 INTO v_next
        FROM "Account" WHERE "shopId" = p_shop_id AND "isCustomer" = v_is_customer;
        v_code := v_prefix || v_next;
        EXIT WHEN NOT EXISTS(SELECT 1 FROM "Account" WHERE "shopId"=p_shop_id AND lower(code)=lower(v_code));
        v_guard := v_guard + 1;
        IF v_guard > 100 THEN RETURN jsonb_build_object('ok', false, 'code', 'code_collision'); END IF;
      END LOOP;
    ELSE
      IF EXISTS(SELECT 1 FROM "Account" x WHERE x."shopId" = p_shop_id AND lower(x.code) = lower(v_code)) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'duplicate_code');
      END IF;
    END IF;
    v_id := gen_random_uuid()::text;
    INSERT INTO "Account" (
      id, "shopId", code, salutation, "firstName", "middleName", "lastName",
      parent, "groupId", "isCustomer", status, website, memo,
      "openingBalance", "retainerAvailable", "creditAvailable",
      "licenseNumber", "gstTinNumber", "cstNumber", "creditDays", "openingDate",
      "stateCode",
      "updatedAt"
    ) VALUES (
      v_id, p_shop_id, v_code, nullif(btrim(p_salutation),''), v_first, nullif(btrim(p_middle_name),''), v_last,
      nullif(btrim(p_parent),''), v_group_id, v_is_customer, p_status, nullif(btrim(p_website),''), nullif(btrim(p_memo),''),
      v_opening, CASE WHEN v_is_customer THEN v_opening ELSE 0 END, CASE WHEN NOT v_is_customer THEN v_opening ELSE 0 END,
      nullif(btrim(p_license_number),''), nullif(btrim(p_gst_tin),''), nullif(btrim(p_cst),''), v_credit_days, v_open_date,
      nullif(btrim(p_state_code), ''),
      now()
    );
  END IF;

  SELECT ad.id INTO v_address_id FROM "Address" ad WHERE ad."shopId"=p_shop_id AND ad."entityId"=v_id ORDER BY ad."sortOrder", ad.id LIMIT 1;
  IF v_address_id IS NULL THEN
    v_address_id := gen_random_uuid()::text;
    INSERT INTO "Address" (id, "shopId", "entityId", "entityType", address1, city, state, zip, "sortOrder", "updatedAt")
    VALUES (v_address_id, p_shop_id, v_id, v_entity_type, nullif(btrim(p_address1),''), nullif(btrim(p_city),''), nullif(btrim(p_state),''), nullif(btrim(p_zip),''), 0, now());
  ELSE
    UPDATE "Address" SET address1=nullif(btrim(p_address1),''), city=nullif(btrim(p_city),''), state=nullif(btrim(p_state),''), zip=nullif(btrim(p_zip),'') WHERE id=v_address_id;
  END IF;

  SELECT cc.id INTO v_comm_id FROM "ContactCommunication" cc WHERE cc."shopId"=p_shop_id AND cc."addressId"=v_address_id ORDER BY cc.id LIMIT 1;
  IF v_comm_id IS NULL THEN
    INSERT INTO "ContactCommunication" (id, "shopId", "addressId", phone, mobile, email, "updatedAt")
    VALUES (gen_random_uuid()::text, p_shop_id, v_address_id, nullif(btrim(p_phone),''), nullif(btrim(p_mobile),''), nullif(btrim(p_email),''), now());
  ELSE
    UPDATE "ContactCommunication" SET phone=nullif(btrim(p_phone),''), mobile=nullif(btrim(p_mobile),''), email=nullif(btrim(p_email),'') WHERE id=v_comm_id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'id', v_id, 'code', v_code);
END;
$$;
