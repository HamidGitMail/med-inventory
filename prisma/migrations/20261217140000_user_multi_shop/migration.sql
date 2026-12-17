-- Dedicated user management: create one user with several shop/role assignments,
-- and list users across every shop for the super admin.

CREATE OR REPLACE FUNCTION hb_user_create(
  p_login text, p_display text, p_hash text, p_assignments jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_login text := btrim(coalesce(p_login, ''));
  v_user_id text;
  v_item jsonb;
  v_shop_id text;
  v_role_id text;
BEGIN
  IF v_login = '' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'name_required');
  END IF;
  IF nullif(btrim(coalesce(p_hash, '')), '') IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'password_required');
  END IF;
  IF p_assignments IS NULL OR jsonb_typeof(p_assignments) <> 'array'
     OR jsonb_array_length(p_assignments) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'bad_assignment');
  END IF;
  IF EXISTS (SELECT 1 FROM "User" WHERE lower("loginName") = lower(v_login)) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'duplicate_name');
  END IF;

  -- Validate everything before writing, so a bad row cannot leave a half-created user.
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

  v_user_id := gen_random_uuid()::text;
  INSERT INTO "User" ("id", "loginName", "passwordHash", "displayName", "isActive", "createdAt", "updatedAt")
  VALUES (v_user_id, v_login, p_hash, nullif(btrim(coalesce(p_display, '')), ''), true, now(), now());

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_assignments)
  LOOP
    INSERT INTO "UserShop" ("id", "userId", "shopId", "roleId")
    VALUES (
      gen_random_uuid()::text,
      v_user_id,
      v_item->>'shopId',
      v_item->>'roleId'
    );
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'id', v_user_id);
END;
$$;

CREATE OR REPLACE FUNCTION hb_users_all_list()
RETURNS TABLE (
  id text, login_name text, display_name text,
  is_active boolean, is_super_admin boolean, created_at timestamp
)
LANGUAGE sql
STABLE
AS $$
  SELECT u.id, u."loginName", u."displayName", u."isActive", u."isSuperAdmin", u."createdAt"
  FROM "User" u
  ORDER BY u."loginName";
$$;
