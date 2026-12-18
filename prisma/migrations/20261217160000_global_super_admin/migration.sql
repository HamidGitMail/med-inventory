-- Super admins are global users: they belong to no shop and can see every shop.

-- A super admin no longer needs a shop to be created.
DROP FUNCTION IF EXISTS hb_super_admin_create(text, text, text, text);

CREATE OR REPLACE FUNCTION hb_super_admin_create(
  p_login text, p_display text, p_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_user_id text;
BEGIN
  IF btrim(coalesce(p_login, '')) = '' OR btrim(coalesce(p_hash, '')) = '' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'password_required');
  END IF;
  IF EXISTS (SELECT 1 FROM "User" WHERE lower("loginName") = lower(p_login)) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'duplicate_name');
  END IF;

  v_user_id := gen_random_uuid()::text;
  INSERT INTO "User" ("id", "loginName", "passwordHash", "displayName", "isSuperAdmin", "createdAt", "updatedAt")
  VALUES (v_user_id, p_login, p_hash, nullif(btrim(coalesce(p_display, '')), ''), true, now(), now());

  RETURN jsonb_build_object('ok', true, 'id', v_user_id);
END;
$$;

-- Remove any legacy shop links from existing super admins.
DELETE FROM "UserShop" us
USING "User" u
WHERE us."userId" = u.id AND u."isSuperAdmin" = true;

-- Password changes are by user id, so they also work for a shop-less super admin.
CREATE OR REPLACE FUNCTION hb_user_password_set(p_shop_id text, p_user_id text, p_hash text)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE "User"
  SET "passwordHash" = p_hash, "updatedAt" = now()
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found');
  END IF;
  RETURN jsonb_build_object('ok', true, 'id', p_user_id);
END;
$$;
