-- Make system groups global (shopId = NULL) instead of per-shop.

-- 1. Allow NULL shopId on Group
ALTER TABLE "Group" ALTER COLUMN "shopId" DROP NOT NULL;

-- 2. Replace the composite unique with partial indexes:
--    - shop groups: unique per (shopId, domain, name) where shopId IS NOT NULL
--    - global groups: unique per (domain, name) where shopId IS NULL
ALTER TABLE "Group" DROP CONSTRAINT IF EXISTS "Group_shopId_domain_name_key";
CREATE UNIQUE INDEX "Group_shop_domain_name_key"
  ON "Group" ("shopId", domain, name) WHERE "shopId" IS NOT NULL;
CREATE UNIQUE INDEX "Group_global_domain_name_key"
  ON "Group" (domain, name) WHERE "shopId" IS NULL;

-- 3. Insert the 14 global system groups
INSERT INTO "Group" (id, "shopId", name, description, domain, "isSystem", "createdAt", "updatedAt") VALUES
  (gen_random_uuid()::text, NULL, 'Oral Solids',              'Tablets, Capsules, Lozenges, Chewables, Dispersible Tablets',                        'ITEM',        true, now(), now()),
  (gen_random_uuid()::text, NULL, 'Oral Liquids',             'Syrups, Suspensions, Oral Drops, Solutions, Tonics',                                 'ITEM',        true, now(), now()),
  (gen_random_uuid()::text, NULL, 'Injectables & IV',         'Injections (Ampoules/Vials), IV Fluids, Infusions, Vaccines',                       'ITEM',        true, now(), now()),
  (gen_random_uuid()::text, NULL, 'Topicals',                 'Ointments, Creams, Gels, Lotions, Powders, Sprays',                                 'ITEM',        true, now(), now()),
  (gen_random_uuid()::text, NULL, 'Eye, Ear & Nasal',         'Eye Drops, Ear Drops, Nasal Drops, Nasal Sprays',                                   'ITEM',        true, now(), now()),
  (gen_random_uuid()::text, NULL, 'Respiratory',              'Inhalers, Rotacaps, Nebulizer Respules',                                             'ITEM',        true, now(), now()),
  (gen_random_uuid()::text, NULL, 'Surgical & Consumables',   'Syringes & Needles, Bandages & Gauze, Cotton, Gloves, Catheters, IV Sets',          'ITEM',        true, now(), now()),
  (gen_random_uuid()::text, NULL, 'Nutraceuticals & OTC',     'Vitamins & Supplements, Protein Powders, Baby Care, First Aid, Personal Care',      'ITEM',        true, now(), now()),
  (gen_random_uuid()::text, NULL, 'Customers (Credit / Udhaar)', 'Regular Customers, Walk-in Cash Customers, Chronic/Monthly Medicine Customers',  'CUSTOMER',    true, now(), now()),
  (gen_random_uuid()::text, NULL, 'Personal & Family',           'Family / Relatives, Friends, Self / Owner Drawings',                             'CUSTOMER',    true, now(), now()),
  (gen_random_uuid()::text, NULL, 'Medical & Staff',             'Doctors / Prescribers, Clinic / Hospital Accounts, Staff / Employees',           'CUSTOMER',    true, now(), now()),
  (gen_random_uuid()::text, NULL, 'Institutional / Third-Party', 'Insurance / TPA, Government Health Schemes, Corporate / Panel Accounts',         'CUSTOMER',    true, now(), now()),
  (gen_random_uuid()::text, NULL, 'Suppliers & Vendors',      'Wholesale Distributors, Stockists, Company Direct / C&F Agents, Surgical Suppliers', 'DISTRIBUTOR', true, now(), now()),
  (gen_random_uuid()::text, NULL, 'Expenses & Operations',    'Rent & Landlord, Electricity & Utilities, Transport & Courier, Bank & Cash Accounts','DISTRIBUTOR', true, now(), now());

-- 4. Update hb_groups_list: return global + shop groups
DROP FUNCTION IF EXISTS hb_groups_list(text);
CREATE OR REPLACE FUNCTION hb_groups_list(p_shop_id text)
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
    (SELECT count(*)::integer FROM "Item" i
      WHERE i."groupId" = g.id AND i."shopId" = p_shop_id),
    (SELECT count(*)::integer FROM "Account" a
      WHERE a."groupId" = g.id AND a."shopId" = p_shop_id),
    g."isSystem"
  FROM "Group" g
  WHERE g."shopId" = p_shop_id
     OR (g."isSystem" AND g."shopId" IS NULL)
  ORDER BY g."isSystem" DESC, g.domain ASC, g.name ASC;
$$;

-- 5. Update hb_group_get: allow fetching global groups
CREATE OR REPLACE FUNCTION hb_group_get(p_shop_id text, p_id text)
RETURNS TABLE (
  id          text,
  name        text,
  description text,
  domain      text
) LANGUAGE sql STABLE AS $$
  SELECT g.id, g.name, g.description, g.domain::text
  FROM "Group" g
  WHERE g.id = p_id
    AND (g."shopId" = p_shop_id OR (g."isSystem" AND g."shopId" IS NULL))
  LIMIT 1;
$$;

-- 6. hb_group_delete already blocks isSystem (previous migration). No change needed.

-- 7. Remove per-shop seeding from hb_shop_create (revert to pre-seed version)
CREATE OR REPLACE FUNCTION hb_shop_create(
  p_name text, p_city text, p_phone text,
  p_owner_login text, p_owner_display text, p_owner_hash text
)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_shop_id text;
  v_user_id text;
  v_owner_role_id text;
  v_manager_role_id text;
  v_staff_role_id text;
BEGIN
  IF btrim(coalesce(p_name, '')) = '' OR btrim(coalesce(p_owner_login, '')) = ''
     OR btrim(coalesce(p_owner_hash, '')) = '' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'name_required');
  END IF;
  IF EXISTS (SELECT 1 FROM "User" WHERE "loginName" = p_owner_login) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'duplicate_name');
  END IF;

  v_shop_id := gen_random_uuid()::text;
  INSERT INTO "Shop" ("id", "name", "city", "phone", "createdAt", "updatedAt")
  VALUES (v_shop_id, p_name, p_city, p_phone, now(), now());

  v_owner_role_id := gen_random_uuid()::text;
  v_manager_role_id := gen_random_uuid()::text;
  v_staff_role_id := gen_random_uuid()::text;
  INSERT INTO "Role" ("id", "shopId", "name", "description", "isSystem", "createdAt", "updatedAt") VALUES
    (v_owner_role_id, v_shop_id, 'Owner', 'Full access to all modules', true, now(), now()),
    (v_manager_role_id, v_shop_id, 'Manager', 'Full access except user management', true, now(), now()),
    (v_staff_role_id, v_shop_id, 'Staff', 'Sales person: invoices, credit notes and payments', true, now(), now());

  INSERT INTO "RoleModuleAccess" ("id", "roleId", "moduleId", "access")
  SELECT gen_random_uuid()::text, v_owner_role_id, m.id, 7 FROM "Module" m;

  INSERT INTO "RoleModuleAccess" ("id", "roleId", "moduleId", "access")
  SELECT gen_random_uuid()::text, v_manager_role_id, m.id,
    CASE WHEN m.name = 'USERS' THEN 0 ELSE 7 END
  FROM "Module" m;

  INSERT INTO "RoleModuleAccess" ("id", "roleId", "moduleId", "access")
  SELECT gen_random_uuid()::text, v_staff_role_id, m.id,
    CASE
      WHEN m.name IN ('INVOICES', 'CREDIT_NOTES', 'PAYMENTS') THEN 3
      WHEN m.name IN ('DASHBOARD', 'ITEMS', 'ACCOUNTS', 'STOCK', 'REPORTS', 'LABELS') THEN 1
      ELSE 0
    END
  FROM "Module" m;

  v_user_id := gen_random_uuid()::text;
  INSERT INTO "User" ("id", "loginName", "passwordHash", "displayName", "createdAt", "updatedAt")
  VALUES (v_user_id, p_owner_login, p_owner_hash, p_owner_display, now(), now());

  INSERT INTO "UserShop" ("id", "userId", "shopId", "roleId")
  VALUES (gen_random_uuid()::text, v_user_id, v_shop_id, v_owner_role_id);

  RETURN jsonb_build_object('ok', true, 'id', v_shop_id);
END;
$$;

-- 8. Drop the per-shop seed helper (no longer needed)
DROP FUNCTION IF EXISTS hb_seed_system_groups(text);
