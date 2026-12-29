DROP FUNCTION IF EXISTS hb_shop_get(text);
CREATE OR REPLACE FUNCTION hb_shop_get(p_shop_id text)
RETURNS TABLE (
  id text, name text, greeting text, address text, city text,
  state text, phone text, email text, pin text,
  website text, license_number text, gst_tin_number text, cst_number text,
  state_code text, is_distributor boolean
)
LANGUAGE sql STABLE AS $$
  SELECT s.id, s.name, s.greeting, s.address, s.city,
         s.state, s.phone, s.email, s.pin,
         s.website, s."licenseNumber", s."gstTinNumber", s."cstNumber",
         s."stateCode", s."isDistributor"
  FROM "Shop" s WHERE s.id = p_shop_id;
$$;
