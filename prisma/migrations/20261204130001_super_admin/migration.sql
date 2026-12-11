-- Super admin: a platform account (role SUPER_ADMIN) that can open any shop.
-- Shop users only ever see their own shop; the shop id in the session decides
-- which shop every procedure reads. Only a super admin session may change it.

-- The enum value is added in 20261204125900_super_admin_role (PostgreSQL cannot
-- use a new enum value in the same transaction that adds it).

-- Shop users never see or touch super admin accounts.
create or replace function hb_users_list(p_shop_id text)
returns table (id text, login_name text, display_name text, role text, is_active boolean, created_at timestamp)
language sql stable as $$
  select u.id, u."loginName", u."displayName", u.role::text, u."isActive", u."createdAt"
  from "User" u
  where u."shopId" = p_shop_id and u.role <> 'SUPER_ADMIN'
  order by u."createdAt";
$$;

create or replace function hb_user_save(
  p_shop_id text, p_id text, p_login_name text, p_display_name text, p_role text, p_password_hash text, p_is_active boolean
) returns jsonb language plpgsql as $$
declare
  v_id text := nullif(btrim(coalesce(p_id,'')),'');
  v_login text := btrim(coalesce(p_login_name,''));
  v_role "UserRole";
begin
  if v_login = '' then return jsonb_build_object('ok', false, 'code', 'name_required'); end if;
  if p_role not in ('OWNER','ADMIN','STAFF') then return jsonb_build_object('ok', false, 'code', 'bad_type'); end if;
  v_role := p_role::"UserRole";

  if exists (select 1 from "User" u where lower(u."loginName") = lower(v_login) and (v_id is null or u.id <> v_id)) then
    return jsonb_build_object('ok', false, 'code', 'duplicate_name');
  end if;

  if v_id is null then
    if nullif(btrim(coalesce(p_password_hash,'')),'') is null then
      return jsonb_build_object('ok', false, 'code', 'password_required');
    end if;
    insert into "User"(id, "shopId", "loginName", "passwordHash", "displayName", role, "isActive", "updatedAt")
    values (gen_random_uuid()::text, p_shop_id, v_login, p_password_hash, nullif(btrim(coalesce(p_display_name,'')),''), v_role, coalesce(p_is_active,true), now())
    returning id into v_id;
  else
    update "User" set
      "loginName" = v_login,
      "displayName" = nullif(btrim(coalesce(p_display_name,'')),''),
      role = v_role,
      "isActive" = coalesce(p_is_active,true),
      "passwordHash" = coalesce(nullif(btrim(coalesce(p_password_hash,'')),''), "passwordHash"),
      "updatedAt" = now()
    where id = v_id and "shopId" = p_shop_id and role <> 'SUPER_ADMIN';
    if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function hb_user_delete(p_shop_id text, p_id text)
returns jsonb language plpgsql as $$
declare v_count integer;
begin
  select count(*) into v_count from "User" where "shopId" = p_shop_id and role <> 'SUPER_ADMIN';
  if v_count <= 1 then
    return jsonb_build_object('ok', false, 'code', 'in_use');
  end if;
  delete from "User" where id = p_id and "shopId" = p_shop_id and role <> 'SUPER_ADMIN';
  if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Platform admin: shops and super admins.
create or replace function hb_shops_list()
returns table (id text, name text, city text, phone text, created_at timestamp, user_count integer)
language sql stable as $$
  select s.id, s.name, s.city, s.phone, s."createdAt",
         (select count(*)::int from "User" u where u."shopId" = s.id and u.role <> 'SUPER_ADMIN')
  from "Shop" s
  order by s.name;
$$;

create or replace function hb_shop_create(
  p_name text, p_city text, p_phone text, p_owner_login text, p_owner_display text, p_owner_hash text
) returns jsonb language plpgsql as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_login text := btrim(coalesce(p_owner_login, ''));
  v_shop_id text := gen_random_uuid()::text;
begin
  if v_name = '' or v_login = '' then return jsonb_build_object('ok', false, 'code', 'name_required'); end if;
  if nullif(btrim(coalesce(p_owner_hash,'')),'') is null then return jsonb_build_object('ok', false, 'code', 'password_required'); end if;
  if exists (select 1 from "User" u where lower(u."loginName") = lower(v_login)) then
    return jsonb_build_object('ok', false, 'code', 'duplicate_name');
  end if;

  insert into "Shop"(id, name, city, phone, "isDistributor", "updatedAt")
  values (v_shop_id, v_name, nullif(btrim(coalesce(p_city,'')),''), nullif(btrim(coalesce(p_phone,'')),''), false, now());

  insert into "ShopSettings"(id, "shopId", "settingName", "updatedAt")
  values (gen_random_uuid()::text, v_shop_id, v_name, now());

  insert into "Group"(id, "shopId", name, description, domain, "updatedAt") values
    (gen_random_uuid()::text, v_shop_id, 'ALL ITEMS', 'Every item in the catalogue', 'ITEM', now()),
    (gen_random_uuid()::text, v_shop_id, 'ALL CUSTOMERS', 'Every customer account', 'CUSTOMER', now()),
    (gen_random_uuid()::text, v_shop_id, 'ALL DISTRIBUTORS', 'Every distributor account', 'DISTRIBUTOR', now());

  insert into "User"(id, "shopId", "loginName", "passwordHash", "displayName", role, "isActive", "updatedAt")
  values (gen_random_uuid()::text, v_shop_id, v_login, p_owner_hash, nullif(btrim(coalesce(p_owner_display,'')),''), 'OWNER', true, now());

  return jsonb_build_object('ok', true, 'id', v_shop_id);
end;
$$;

create or replace function hb_super_admins_list()
returns table (id text, login_name text, display_name text, is_active boolean, created_at timestamp)
language sql stable as $$
  select u.id, u."loginName", u."displayName", u."isActive", u."createdAt"
  from "User" u
  where u.role = 'SUPER_ADMIN'
  order by u."createdAt";
$$;

create or replace function hb_super_admin_create(
  p_shop_id text, p_login_name text, p_display_name text, p_password_hash text
) returns jsonb language plpgsql as $$
declare
  v_login text := btrim(coalesce(p_login_name, ''));
  v_id text;
begin
  if v_login = '' then return jsonb_build_object('ok', false, 'code', 'name_required'); end if;
  if nullif(btrim(coalesce(p_password_hash,'')),'') is null then return jsonb_build_object('ok', false, 'code', 'password_required'); end if;
  if exists (select 1 from "User" u where lower(u."loginName") = lower(v_login)) then
    return jsonb_build_object('ok', false, 'code', 'duplicate_name');
  end if;
  insert into "User"(id, "shopId", "loginName", "passwordHash", "displayName", role, "isActive", "updatedAt")
  values (gen_random_uuid()::text, p_shop_id, v_login, p_password_hash, nullif(btrim(coalesce(p_display_name,'')),''), 'SUPER_ADMIN', true, now())
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;
