-- Add toggle active function for user management
CREATE OR REPLACE FUNCTION hb_user_toggle_active(p_user_id text, p_active boolean)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE "User" SET "isActive" = p_active, "updatedAt" = now() WHERE id = p_user_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found');
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;
