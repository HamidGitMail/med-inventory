-- RBAC migration dropped "User"."role" but hb_super_admins_list() was never updated.
-- Use the isSuperAdmin flag introduced by that migration instead.

DROP FUNCTION IF EXISTS hb_super_admins_list();

CREATE OR REPLACE FUNCTION hb_super_admins_list()
RETURNS TABLE (id text, login_name text, display_name text, is_active boolean, created_at timestamp)
LANGUAGE sql
STABLE
AS $$
  SELECT u.id, u."loginName", u."displayName", u."isActive", u."createdAt"
  FROM "User" u
  WHERE u."isSuperAdmin" = true
  ORDER BY u."createdAt";
$$;
