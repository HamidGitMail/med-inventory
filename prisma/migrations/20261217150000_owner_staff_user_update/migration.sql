-- Super admin user editing and sales-focused Staff access.

-- The old throttle function still referenced the dropped User."shopId" column.
CREATE OR REPLACE FUNCTION hb_login_failed(p_login text)
RETURNS jsonb
LANGUAGE sql
AS $$
  SELECT hb_login_failure(p_login);
$$;

-- Update a user and replace all of their shop/role assignments in one transaction.
CREATE OR REPLACE FUNCTION hb_user_update(
  p_user_id text, p_login text, p_display text, p_hash text,
  p_active boolean, p_assignments jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_login text := btrim(coalesce(p_login, ''));
  v_item jsonb;
  v_shop_id text;
  v_role_id text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "User" WHERE id = p_user_id) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found');
  END IF;
  IF v_login = '' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'name_required');
  END IF;
  IF EXISTS (SELECT 1 FROM "User" WHERE lower("loginName") = lower(v_login) AND id <> p_user_id) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'duplicate_name');
  END IF;
  IF p_assignments IS NULL OR jsonb_typeof(p_assignments) <> 'array'
     OR jsonb_array_length(p_assignments) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'bad_assignment');
  END IF;

  -- Validate every row before writing, so a bad assignment cannot leave a half-updated user.
  FOR v_item IN SELECT value FROM jsonb_array_elements(p_assignments)
  LOOP
    v_shop_id := nullif(btrim(coalesce(v_item->>'shopId', '')), '');
    v_role_id := nullif(btrim(coalesce(v_item->>'roleId', '')), '');
    IF v_shop_id IS NULL OR v_role_id IS NULL
       OR NOT EXISTS (SELECT 1 FROM "Shop" WHERE id = v_shop_id)
       OR NOT EXISTS (SELECT 1 FROM "Role" WHERE id = v_role_id AND "shopId" = v_shop_id) THEN
      RETURN jsonb_build_object('ok', false, 'code', 'bad_assignment');
    END IF;
  END LOOP;

  IF (SELECT count(*) FROM jsonb_array_elements(p_assignments))
     <> (SELECT count(DISTINCT e.value->>'shopId') FROM jsonb_array_elements(p_assignments) e) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'bad_assignment');
  END IF;

  UPDATE "User" SET
    "loginName" = v_login,
    "displayName" = nullif(btrim(coalesce(p_display, '')), ''),
    "isActive" = coalesce(p_active, true),
    "updatedAt" = now()
  WHERE id = p_user_id;

  -- Blank password means "keep the current one".
  IF nullif(btrim(coalesce(p_hash, '')), '') IS NOT NULL THEN
    UPDATE "User" SET "passwordHash" = p_hash, "updatedAt" = now() WHERE id = p_user_id;
  END IF;

  DELETE FROM "UserShop"
  WHERE "userId" = p_user_id
    AND "shopId" NOT IN (SELECT e.value->>'shopId' FROM jsonb_array_elements(p_assignments) e);

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_assignments)
  LOOP
    INSERT INTO "UserShop" ("id", "userId", "shopId", "roleId")
    VALUES (gen_random_uuid()::text, p_user_id, v_item->>'shopId', v_item->>'roleId')
    ON CONFLICT ("userId", "shopId") DO UPDATE SET "roleId" = EXCLUDED."roleId";
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'id', p_user_id);
END;
$$;

-- Staff is the sales person: write sales modules, read the supporting ones, nothing else.
-- Owner and Manager keep their existing permissions and stay separate roles.
INSERT INTO "RoleModuleAccess" ("id", "roleId", "moduleId", "access")
SELECT gen_random_uuid()::text, r.id, m.id, 0
FROM "Role" r CROSS JOIN "Module" m
WHERE lower(r.name) = 'staff'
  AND NOT EXISTS (SELECT 1 FROM "RoleModuleAccess" a WHERE a."roleId" = r.id AND a."moduleId" = m.id);

UPDATE "RoleModuleAccess" a
SET "access" = CASE
  WHEN m.name IN ('INVOICES', 'CREDIT_NOTES', 'PAYMENTS') THEN 3
  WHEN m.name IN ('DASHBOARD', 'ITEMS', 'ACCOUNTS', 'STOCK', 'REPORTS', 'LABELS') THEN 1
  ELSE 0
END
FROM "Role" r, "Module" m
WHERE a."roleId" = r.id AND a."moduleId" = m.id AND lower(r.name) = 'staff';

-- New shops get the same role set as existing shops (Owner, Manager, Staff).
CREATE OR REPLACE FUNCTION hb_shop_create(
  p_name text, p_city text, p_phone text,
  p_owner_login text, p_owner_display text, p_owner_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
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
