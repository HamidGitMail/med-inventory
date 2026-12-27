-- System groups: seeded per shop on creation, cannot be deleted.

ALTER TABLE "Group" ADD COLUMN "isSystem" BOOLEAN NOT NULL DEFAULT false;

-- ---------------------------------------------------------------------------
-- Seed helper: inserts system groups for one shop (skips duplicates).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION hb_seed_system_groups(p_shop_id text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_groups jsonb := '[
    {"name":"Oral Solids",              "desc":"Tablets, Capsules, Lozenges, Chewables, Dispersible Tablets",                       "domain":"ITEM"},
    {"name":"Oral Liquids",             "desc":"Syrups, Suspensions, Oral Drops, Solutions, Tonics",                                "domain":"ITEM"},
    {"name":"Injectables & IV",         "desc":"Injections (Ampoules/Vials), IV Fluids, Infusions, Vaccines",                      "domain":"ITEM"},
    {"name":"Topicals",                 "desc":"Ointments, Creams, Gels, Lotions, Powders, Sprays",                                "domain":"ITEM"},
    {"name":"Eye, Ear & Nasal",         "desc":"Eye Drops, Ear Drops, Nasal Drops, Nasal Sprays",                                  "domain":"ITEM"},
    {"name":"Respiratory",              "desc":"Inhalers, Rotacaps, Nebulizer Respules",                                            "domain":"ITEM"},
    {"name":"Surgical & Consumables",   "desc":"Syringes & Needles, Bandages & Gauze, Cotton, Gloves, Catheters, IV Sets",         "domain":"ITEM"},
    {"name":"Nutraceuticals & OTC",     "desc":"Vitamins & Supplements, Protein Powders, Baby Care, First Aid, Personal Care",     "domain":"ITEM"},

    {"name":"Customers (Credit / Udhaar)", "desc":"Regular Customers, Walk-in Cash Customers, Chronic/Monthly Medicine Customers", "domain":"CUSTOMER"},
    {"name":"Personal & Family",           "desc":"Family / Relatives, Friends, Self / Owner Drawings",                            "domain":"CUSTOMER"},
    {"name":"Medical & Staff",             "desc":"Doctors / Prescribers, Clinic / Hospital Accounts, Staff / Employees",          "domain":"CUSTOMER"},
    {"name":"Institutional / Third-Party", "desc":"Insurance / TPA, Government Health Schemes, Corporate / Panel Accounts",        "domain":"CUSTOMER"},

    {"name":"Suppliers & Vendors",      "desc":"Wholesale Distributors, Stockists, Company Direct / C&F Agents, Surgical Suppliers","domain":"DISTRIBUTOR"},
    {"name":"Expenses & Operations",    "desc":"Rent & Landlord, Electricity & Utilities, Transport & Courier, Bank & Cash Accounts","domain":"DISTRIBUTOR"}
  ]';
  v_item jsonb;
BEGIN
  FOR v_item IN SELECT jsonb_array_elements(v_groups)
  LOOP
    INSERT INTO "Group" (id, "shopId", name, description, domain, "isSystem", "createdAt", "updatedAt")
    VALUES (
      gen_random_uuid()::text, p_shop_id,
      v_item->>'name', v_item->>'desc',
      (v_item->>'domain')::"EntityDomain",
      true, now(), now()
    )
    ON CONFLICT ("shopId", domain, name) DO NOTHING;
  END LOOP;
END;
$$;

-- ---------------------------------------------------------------------------
-- Update hb_shop_create to seed system groups on new shop.
-- ---------------------------------------------------------------------------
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

  -- Seed system groups
  PERFORM hb_seed_system_groups(v_shop_id);

  RETURN jsonb_build_object('ok', true, 'id', v_shop_id);
END;
$$;

-- ---------------------------------------------------------------------------
-- Update hb_groups_list to return is_system flag.
-- ---------------------------------------------------------------------------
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
      WHERE i."groupId" = g.id AND i."shopId" = g."shopId"),
    (SELECT count(*)::integer FROM "Account" a
      WHERE a."groupId" = g.id AND a."shopId" = g."shopId"),
    g."isSystem"
  FROM "Group" g
  WHERE g."shopId" = p_shop_id
  ORDER BY g."isSystem" DESC, g.domain ASC, g.name ASC;
$$;

-- ---------------------------------------------------------------------------
-- Update hb_group_delete to block system groups.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION hb_group_delete(p_shop_id text, p_id text)
RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Group" WHERE id = p_id AND "shopId" = p_shop_id AND "isSystem" = true) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'system_group');
  END IF;

  DELETE FROM "Group" WHERE id = p_id AND "shopId" = p_shop_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found');
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;
