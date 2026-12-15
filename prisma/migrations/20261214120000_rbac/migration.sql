-- RBAC: Module-level permissions with multi-shop users
-- This migration:
--   1. Creates Module, Role, RoleModuleAccess, UserShop tables
--   2. Seeds the Module rows
--   3. For each existing shop, creates system roles (Owner, Manager, Staff) with module access
--   4. Migrates existing User rows into UserShop join table
--   5. Drops old columns (shopId, role) from User, drops UserRole enum

-- =====================================================================
-- Step 1: Create new tables
-- =====================================================================

CREATE TABLE "Module" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "Module_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Module_name_key" ON "Module"("name");

CREATE TABLE "Role" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Role_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Role_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Role_shopId_name_key" ON "Role"("shopId", "name");

CREATE TABLE "RoleModuleAccess" (
    "id" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "moduleId" TEXT NOT NULL,
    "access" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "RoleModuleAccess_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RoleModuleAccess_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "RoleModuleAccess_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "Module"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "RoleModuleAccess_roleId_moduleId_key" ON "RoleModuleAccess"("roleId", "moduleId");

CREATE TABLE "UserShop" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    CONSTRAINT "UserShop_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "UserShop_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "UserShop_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "UserShop_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "UserShop_userId_shopId_key" ON "UserShop"("userId", "shopId");
CREATE INDEX "UserShop_shopId_idx" ON "UserShop"("shopId");

-- =====================================================================
-- Step 2: Seed modules
-- =====================================================================

INSERT INTO "Module" ("id", "name", "displayName", "sortOrder") VALUES
  ('mod_dashboard',         'DASHBOARD',          'Dashboard',           1),
  ('mod_items',             'ITEMS',              'Items',               2),
  ('mod_groups',            'GROUPS',             'Groups',              3),
  ('mod_accounts',          'ACCOUNTS',           'Accounts',            4),
  ('mod_invoices',          'INVOICES',           'Invoices',            5),
  ('mod_credit_notes',      'CREDIT_NOTES',       'Credit Notes',        6),
  ('mod_bills',             'BILLS',              'Bills',               7),
  ('mod_dist_credit_notes', 'DIST_CREDIT_NOTES',  'Dist. Credit Notes',  8),
  ('mod_stock',             'STOCK',              'Stock',               9),
  ('mod_payments',          'PAYMENTS',           'Payments',           10),
  ('mod_retainers',         'RETAINERS',          'Retainers',          11),
  ('mod_credits',           'CREDITS',            'Credits',            12),
  ('mod_expenses',          'EXPENSES',           'Expenses',           13),
  ('mod_reports',           'REPORTS',            'Reports',            14),
  ('mod_labels',            'LABELS',             'Labels',             15),
  ('mod_data_transfer',     'DATA_TRANSFER',      'Data Transfer',      16),
  ('mod_settings',          'SETTINGS',           'Settings',           17),
  ('mod_users',             'USERS',              'Users',              18),
  ('mod_audit_log',         'AUDIT_LOG',          'Audit Log',          19),
  ('mod_roles',             'ROLES',              'Roles',              20);

-- =====================================================================
-- Step 3: Add isSuperAdmin to User (before we drop role)
-- =====================================================================

ALTER TABLE "User" ADD COLUMN "isSuperAdmin" BOOLEAN NOT NULL DEFAULT false;

-- Set isSuperAdmin for existing SUPER_ADMIN users
UPDATE "User" SET "isSuperAdmin" = true WHERE "role" = 'SUPER_ADMIN';

-- =====================================================================
-- Step 4: Create system roles and module access for each shop
-- =====================================================================

-- Create Owner, Manager, Staff roles for every existing shop.
-- Use concat to create deterministic IDs so we can reference them in Step 5.
INSERT INTO "Role" ("id", "shopId", "name", "description", "isSystem", "createdAt", "updatedAt")
SELECT
  concat('role_owner_', s.id),
  s.id,
  'Owner',
  'Full access to all modules',
  true,
  now(),
  now()
FROM "Shop" s
UNION ALL
SELECT
  concat('role_manager_', s.id),
  s.id,
  'Manager',
  'Full access except user management',
  true,
  now(),
  now()
FROM "Shop" s
UNION ALL
SELECT
  concat('role_staff_', s.id),
  s.id,
  'Staff',
  'Read and write access to core modules',
  true,
  now(),
  now()
FROM "Shop" s;

-- Owner role: all modules, full access (7 = READ|WRITE|DELETE)
INSERT INTO "RoleModuleAccess" ("id", "roleId", "moduleId", "access")
SELECT
  concat('rma_owner_', s.id, '_', m.id),
  concat('role_owner_', s.id),
  m.id,
  7
FROM "Shop" s CROSS JOIN "Module" m;

-- Manager role: all modules except USERS, full access (7)
INSERT INTO "RoleModuleAccess" ("id", "roleId", "moduleId", "access")
SELECT
  concat('rma_manager_', s.id, '_', m.id),
  concat('role_manager_', s.id),
  m.id,
  CASE WHEN m."name" = 'USERS' THEN 0 ELSE 7 END
FROM "Shop" s CROSS JOIN "Module" m;

-- Staff role: core modules READ+WRITE (3), no SETTINGS/USERS/AUDIT_LOG/ROLES/DATA_TRANSFER
INSERT INTO "RoleModuleAccess" ("id", "roleId", "moduleId", "access")
SELECT
  concat('rma_staff_', s.id, '_', m.id),
  concat('role_staff_', s.id),
  m.id,
  CASE
    WHEN m."name" IN ('SETTINGS', 'USERS', 'AUDIT_LOG', 'ROLES', 'DATA_TRANSFER') THEN 0
    WHEN m."name" IN ('DASHBOARD', 'REPORTS', 'LABELS') THEN 1  -- read-only
    ELSE 3  -- READ+WRITE
  END
FROM "Shop" s CROSS JOIN "Module" m;

-- =====================================================================
-- Step 5: Migrate existing User rows into UserShop
-- =====================================================================

INSERT INTO "UserShop" ("id", "userId", "shopId", "roleId")
SELECT
  concat('us_', u.id),
  u.id,
  u."shopId",
  CASE
    WHEN u.role IN ('OWNER', 'SUPER_ADMIN') THEN concat('role_owner_', u."shopId")
    WHEN u.role = 'ADMIN' THEN concat('role_manager_', u."shopId")
    ELSE concat('role_staff_', u."shopId")
  END
FROM "User" u;

-- =====================================================================
-- Step 6: Drop old columns and enum
-- =====================================================================

-- Drop the index on shopId first
DROP INDEX IF EXISTS "User_shopId_idx";

-- Drop the FK constraint
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_shopId_fkey";

-- Drop old columns
ALTER TABLE "User" DROP COLUMN "shopId";
ALTER TABLE "User" DROP COLUMN "role";

-- Drop the enum type (dependent functions already dropped above in Step 7...
-- but Step 7 comes after, so we drop them here too for safety)
DROP FUNCTION IF EXISTS hb_login_lookup(text);
DROP FUNCTION IF EXISTS hb_user_status(text, text);
DROP TYPE "UserRole";

-- =====================================================================
-- Step 7: Update stored functions for new schema
-- =====================================================================

-- Drop functions whose return types change (CREATE OR REPLACE can't change return type)
DROP FUNCTION IF EXISTS hb_login_lookup(text);
DROP FUNCTION IF EXISTS hb_user_status(text, text);
DROP FUNCTION IF EXISTS hb_users_list(text);
DROP FUNCTION IF EXISTS hb_shops_list();
DROP FUNCTION IF EXISTS hb_login_throttle(text);
DROP FUNCTION IF EXISTS hb_login_failure(text);
DROP FUNCTION IF EXISTS hb_login_success(text);
DROP FUNCTION IF EXISTS hb_user_save(text, text, text, text, text, text);
DROP FUNCTION IF EXISTS hb_user_delete(text, text);
DROP FUNCTION IF EXISTS hb_user_password_set(text, text, text);
DROP FUNCTION IF EXISTS hb_shop_create(text, text, text, text, text, text);
DROP FUNCTION IF EXISTS hb_super_admin_create(text, text, text, text);

-- Login lookup now returns user + shops list
CREATE OR REPLACE FUNCTION hb_login_lookup(p_login text)
RETURNS TABLE (
  user_id       text,
  login_name    text,
  password_hash text,
  is_active     boolean,
  is_super_admin boolean,
  shop_count    bigint
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    u.id,
    u."loginName",
    u."passwordHash",
    u."isActive",
    u."isSuperAdmin",
    (SELECT count(*) FROM "UserShop" us WHERE us."userId" = u.id)
  FROM "User" u
  WHERE u."loginName" = p_login
  LIMIT 1;
$$;

-- Get user's shops for shop picker / login
CREATE OR REPLACE FUNCTION hb_user_shops(p_user_id text)
RETURNS TABLE (
  shop_id   text,
  shop_name text,
  city      text,
  role_id   text,
  role_name text
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    s.id,
    s.name,
    s.city,
    r.id,
    r.name
  FROM "UserShop" us
  JOIN "Shop" s ON s.id = us."shopId"
  JOIN "Role" r ON r.id = us."roleId"
  WHERE us."userId" = p_user_id
  ORDER BY s.name;
$$;

-- User status check (called on every request) — now uses UserShop
CREATE OR REPLACE FUNCTION hb_user_status(p_shop_id text, p_user_id text)
RETURNS TABLE (role_id text, role_name text, is_active boolean, login_name text, display_name text, is_super_admin boolean)
LANGUAGE sql
STABLE
AS $$
  SELECT
    r.id,
    r.name,
    u."isActive",
    u."loginName",
    u."displayName",
    u."isSuperAdmin"
  FROM "User" u
  JOIN "UserShop" us ON us."userId" = u.id AND us."shopId" = p_shop_id
  JOIN "Role" r ON r.id = us."roleId"
  WHERE u.id = p_user_id
  LIMIT 1;
$$;

-- Get module access for a role (cached per request)
CREATE OR REPLACE FUNCTION hb_role_module_access(p_role_id text)
RETURNS TABLE (module_name text, access int)
LANGUAGE sql
STABLE
AS $$
  SELECT m.name, rma.access
  FROM "RoleModuleAccess" rma
  JOIN "Module" m ON m.id = rma."moduleId"
  WHERE rma."roleId" = p_role_id;
$$;

-- List users for a shop (updated for UserShop join)
CREATE OR REPLACE FUNCTION hb_users_list(p_shop_id text)
RETURNS TABLE (
  id text, login_name text, display_name text,
  role_id text, role_name text,
  is_active boolean, is_super_admin boolean,
  created_at timestamptz
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    u.id, u."loginName", u."displayName",
    r.id, r.name,
    u."isActive", u."isSuperAdmin",
    u."createdAt"
  FROM "UserShop" us
  JOIN "User" u ON u.id = us."userId"
  JOIN "Role" r ON r.id = us."roleId"
  WHERE us."shopId" = p_shop_id
  ORDER BY u."loginName";
$$;

-- Save user (updated: creates UserShop, not direct shopId)
CREATE OR REPLACE FUNCTION hb_user_save(
  p_shop_id text, p_id text, p_login text, p_display text,
  p_hash text, p_role_id text
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_user_id text;
  v_existing_id text;
BEGIN
  IF p_id IS NOT NULL AND p_id <> '' THEN
    -- Update existing user
    UPDATE "User" SET
      "loginName" = p_login,
      "displayName" = p_display,
      "updatedAt" = now()
    WHERE id = p_id;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'code', 'not_found');
    END IF;
    -- Update password if provided
    IF p_hash <> '' THEN
      UPDATE "User" SET "passwordHash" = p_hash, "updatedAt" = now() WHERE id = p_id;
    END IF;
    -- Update role in UserShop
    UPDATE "UserShop" SET "roleId" = p_role_id WHERE "userId" = p_id AND "shopId" = p_shop_id;
    RETURN jsonb_build_object('ok', true, 'id', p_id);
  ELSE
    -- Check if loginName already exists
    SELECT id INTO v_existing_id FROM "User" WHERE "loginName" = p_login;
    IF v_existing_id IS NOT NULL THEN
      -- Check if user is already in this shop
      IF EXISTS (SELECT 1 FROM "UserShop" WHERE "userId" = v_existing_id AND "shopId" = p_shop_id) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'duplicate_name');
      END IF;
      -- Add existing user to this shop
      INSERT INTO "UserShop" ("id", "userId", "shopId", "roleId")
      VALUES (gen_random_uuid()::text, v_existing_id, p_shop_id, p_role_id);
      RETURN jsonb_build_object('ok', true, 'id', v_existing_id, 'linked', true);
    END IF;
    -- Create new user
    IF p_hash = '' THEN
      RETURN jsonb_build_object('ok', false, 'code', 'password_required');
    END IF;
    v_user_id := gen_random_uuid()::text;
    INSERT INTO "User" ("id", "loginName", "passwordHash", "displayName", "createdAt", "updatedAt")
    VALUES (v_user_id, p_login, p_hash, p_display, now(), now());
    INSERT INTO "UserShop" ("id", "userId", "shopId", "roleId")
    VALUES (gen_random_uuid()::text, v_user_id, p_shop_id, p_role_id);
    RETURN jsonb_build_object('ok', true, 'id', v_user_id);
  END IF;
END;
$$;

-- Delete user from shop (removes UserShop; deletes User if no shops left)
CREATE OR REPLACE FUNCTION hb_user_delete(p_shop_id text, p_user_id text)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM "UserShop" WHERE "userId" = p_user_id AND "shopId" = p_shop_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found');
  END IF;
  -- If user has no shops left, delete the user entirely
  IF NOT EXISTS (SELECT 1 FROM "UserShop" WHERE "userId" = p_user_id) THEN
    DELETE FROM "User" WHERE id = p_user_id;
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- List roles for a shop
CREATE OR REPLACE FUNCTION hb_roles_list(p_shop_id text)
RETURNS TABLE (
  id text, name text, description text,
  is_system boolean, user_count bigint,
  created_at timestamptz
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    r.id, r.name, r.description,
    r."isSystem",
    (SELECT count(*) FROM "UserShop" us WHERE us."roleId" = r.id),
    r."createdAt"
  FROM "Role" r
  WHERE r."shopId" = p_shop_id
  ORDER BY r."isSystem" DESC, r.name;
$$;

-- List all modules
CREATE OR REPLACE FUNCTION hb_modules_list()
RETURNS TABLE (id text, name text, display_name text, sort_order int)
LANGUAGE sql
STABLE
AS $$
  SELECT id, name, "displayName", "sortOrder" FROM "Module" ORDER BY "sortOrder";
$$;

-- Save role
CREATE OR REPLACE FUNCTION hb_role_save(p_shop_id text, p_id text, p_name text, p_description text)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_role_id text;
BEGIN
  IF p_id IS NOT NULL AND p_id <> '' THEN
    UPDATE "Role" SET name = p_name, description = p_description, "updatedAt" = now()
    WHERE id = p_id AND "shopId" = p_shop_id AND "isSystem" = false;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'code', 'not_found');
    END IF;
    RETURN jsonb_build_object('ok', true, 'id', p_id);
  ELSE
    IF EXISTS (SELECT 1 FROM "Role" WHERE "shopId" = p_shop_id AND name = p_name) THEN
      RETURN jsonb_build_object('ok', false, 'code', 'duplicate_name');
    END IF;
    v_role_id := gen_random_uuid()::text;
    INSERT INTO "Role" ("id", "shopId", "name", "description", "createdAt", "updatedAt")
    VALUES (v_role_id, p_shop_id, p_name, p_description, now(), now());
    -- Initialize module access rows (all 0)
    INSERT INTO "RoleModuleAccess" ("id", "roleId", "moduleId", "access")
    SELECT gen_random_uuid()::text, v_role_id, m.id, 0 FROM "Module" m;
    RETURN jsonb_build_object('ok', true, 'id', v_role_id);
  END IF;
END;
$$;

-- Delete role (only non-system roles with no users)
CREATE OR REPLACE FUNCTION hb_role_delete(p_shop_id text, p_role_id text)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Role" WHERE id = p_role_id AND "isSystem" = true) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'system_role');
  END IF;
  IF EXISTS (SELECT 1 FROM "UserShop" WHERE "roleId" = p_role_id) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'role_in_use');
  END IF;
  DELETE FROM "Role" WHERE id = p_role_id AND "shopId" = p_shop_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found');
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- Save role module access (batch update)
CREATE OR REPLACE FUNCTION hb_role_access_save(p_role_id text, p_access jsonb)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_key text;
  v_val int;
BEGIN
  FOR v_key, v_val IN SELECT * FROM jsonb_each_text(p_access)
  LOOP
    UPDATE "RoleModuleAccess" rma
    SET access = v_val::int
    FROM "Module" m
    WHERE rma."roleId" = p_role_id AND rma."moduleId" = m.id AND m.name = v_key;
  END LOOP;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- Update createShop to also create system roles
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
  IF p_name = '' OR p_owner_login = '' OR p_owner_hash = '' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'name_required');
  END IF;
  IF EXISTS (SELECT 1 FROM "User" WHERE "loginName" = p_owner_login) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'duplicate_name');
  END IF;

  v_shop_id := gen_random_uuid()::text;
  INSERT INTO "Shop" ("id", "name", "city", "phone", "createdAt", "updatedAt")
  VALUES (v_shop_id, p_name, p_city, p_phone, now(), now());

  -- Create system roles
  v_owner_role_id := gen_random_uuid()::text;
  v_manager_role_id := gen_random_uuid()::text;
  v_staff_role_id := gen_random_uuid()::text;

  INSERT INTO "Role" ("id", "shopId", "name", "description", "isSystem", "createdAt", "updatedAt") VALUES
    (v_owner_role_id, v_shop_id, 'Owner', 'Full access to all modules', true, now(), now()),
    (v_manager_role_id, v_shop_id, 'Manager', 'Full access except user management', true, now(), now()),
    (v_staff_role_id, v_shop_id, 'Staff', 'Read and write access to core modules', true, now(), now());

  -- Owner: all modules full access
  INSERT INTO "RoleModuleAccess" ("id", "roleId", "moduleId", "access")
  SELECT gen_random_uuid()::text, v_owner_role_id, m.id, 7 FROM "Module" m;

  -- Manager: all except USERS
  INSERT INTO "RoleModuleAccess" ("id", "roleId", "moduleId", "access")
  SELECT gen_random_uuid()::text, v_manager_role_id, m.id,
    CASE WHEN m.name = 'USERS' THEN 0 ELSE 7 END
  FROM "Module" m;

  -- Staff: limited
  INSERT INTO "RoleModuleAccess" ("id", "roleId", "moduleId", "access")
  SELECT gen_random_uuid()::text, v_staff_role_id, m.id,
    CASE
      WHEN m.name IN ('SETTINGS', 'USERS', 'AUDIT_LOG', 'ROLES', 'DATA_TRANSFER') THEN 0
      WHEN m.name IN ('DASHBOARD', 'REPORTS', 'LABELS') THEN 1
      ELSE 3
    END
  FROM "Module" m;

  -- Create owner user
  v_user_id := gen_random_uuid()::text;
  INSERT INTO "User" ("id", "loginName", "passwordHash", "displayName", "createdAt", "updatedAt")
  VALUES (v_user_id, p_owner_login, p_owner_hash, p_owner_display, now(), now());

  INSERT INTO "UserShop" ("id", "userId", "shopId", "roleId")
  VALUES (gen_random_uuid()::text, v_user_id, v_shop_id, v_owner_role_id);

  RETURN jsonb_build_object('ok', true, 'id', v_shop_id);
END;
$$;

-- Update shop listing for admin page
CREATE OR REPLACE FUNCTION hb_shops_list()
RETURNS TABLE (id text, name text, city text, phone text, user_count bigint, created_at timestamptz)
LANGUAGE sql
STABLE
AS $$
  SELECT s.id, s.name, s.city, s.phone,
    (SELECT count(*) FROM "UserShop" us WHERE us."shopId" = s.id),
    s."createdAt"
  FROM "Shop" s
  ORDER BY s.name;
$$;

-- Create super admin (updated for new schema)
CREATE OR REPLACE FUNCTION hb_super_admin_create(
  p_shop_id text, p_login text, p_display text, p_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_user_id text;
  v_owner_role_id text;
BEGIN
  IF p_login = '' OR p_hash = '' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'password_required');
  END IF;
  IF EXISTS (SELECT 1 FROM "User" WHERE "loginName" = p_login) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'duplicate_name');
  END IF;

  -- Find the Owner role for this shop
  SELECT id INTO v_owner_role_id FROM "Role" WHERE "shopId" = p_shop_id AND name = 'Owner' LIMIT 1;

  v_user_id := gen_random_uuid()::text;
  INSERT INTO "User" ("id", "loginName", "passwordHash", "displayName", "isSuperAdmin", "createdAt", "updatedAt")
  VALUES (v_user_id, p_login, p_hash, p_display, true, now(), now());

  INSERT INTO "UserShop" ("id", "userId", "shopId", "roleId")
  VALUES (gen_random_uuid()::text, v_user_id, p_shop_id, v_owner_role_id);

  RETURN jsonb_build_object('ok', true, 'id', v_user_id);
END;
$$;

-- Update login throttle to work without shopId on User
CREATE OR REPLACE FUNCTION hb_login_throttle(p_login text)
RETURNS TABLE (locked_until timestamptz, failed_logins int)
LANGUAGE sql
STABLE
AS $$
  SELECT u."lockedUntil", u."failedLogins"
  FROM "User" u
  WHERE u."loginName" = p_login
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION hb_login_failure(p_login text)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_attempts int;
  v_max_attempts int := 5;
BEGIN
  UPDATE "User"
  SET "failedLogins" = "failedLogins" + 1, "updatedAt" = now()
  WHERE "loginName" = p_login
  RETURNING "failedLogins" INTO v_attempts;

  IF v_attempts >= v_max_attempts THEN
    UPDATE "User"
    SET "lockedUntil" = now() + interval '15 minutes', "updatedAt" = now()
    WHERE "loginName" = p_login;
    RETURN jsonb_build_object('locked', true);
  END IF;

  RETURN jsonb_build_object('locked', false, 'attemptsLeft', v_max_attempts - v_attempts);
END;
$$;

CREATE OR REPLACE FUNCTION hb_login_success(p_user_id text)
RETURNS void
LANGUAGE sql
AS $$
  UPDATE "User" SET "failedLogins" = 0, "lockedUntil" = NULL, "updatedAt" = now() WHERE id = p_user_id;
$$;

-- Password set (no longer needs shopId check since user is global)
CREATE OR REPLACE FUNCTION hb_user_password_set(p_shop_id text, p_user_id text, p_hash text)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
BEGIN
  -- Verify user belongs to this shop
  IF NOT EXISTS (SELECT 1 FROM "UserShop" WHERE "userId" = p_user_id AND "shopId" = p_shop_id) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found');
  END IF;
  UPDATE "User" SET "passwordHash" = p_hash, "updatedAt" = now() WHERE id = p_user_id;
  RETURN jsonb_build_object('ok', true);
END;
$$;
