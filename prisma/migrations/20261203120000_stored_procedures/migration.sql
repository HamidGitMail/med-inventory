-- Stored procedures for every fetch / save / delete the web app performs.
--
-- Conventions
--   * names are prefixed hb_
--   * every tenant-scoped function takes p_shop_id as its first argument
--   * read functions return SETOF / TABLE rows
--   * write functions return jsonb:
--       {"ok": true, "id": "..."}                    success
--       {"ok": false, "code": "duplicate_name"}      domain error
--   * ids for new rows are generated here (gen_random_uuid) so the app never
--     has to know how a row is keyed
--   * "updatedAt" is maintained here because Prisma's @updatedAt only applies
--     to Prisma Client writes

-- ---------------------------------------------------------------------------
-- Authentication
-- ---------------------------------------------------------------------------

create or replace function hb_login_lookup(p_login text)
returns table (
  user_id       text,
  shop_id       text,
  role          "UserRole",
  login_name    text,
  password_hash text,
  is_active     boolean
)
language sql
stable
as $$
  select u.id, u."shopId", u.role, u."loginName", u."passwordHash", u."isActive"
  from "User" u
  where u."loginName" = p_login
  limit 1;
$$;

-- ---------------------------------------------------------------------------
-- Dashboard
-- ---------------------------------------------------------------------------

create or replace function hb_dashboard(p_shop_id text)
returns table (
  shop_name     text,
  greeting      text,
  item_count    integer,
  group_count   integer,
  account_count integer,
  invoice_count integer
)
language sql
stable
as $$
  select
    s.name,
    s.greeting,
    (select count(*)::integer from "Item" i where i."shopId" = s.id),
    (select count(*)::integer from "Group" g where g."shopId" = s.id),
    (select count(*)::integer from "Account" a where a."shopId" = s.id),
    (select count(*)::integer from "Invoice" v where v."shopId" = s.id)
  from "Shop" s
  where s.id = p_shop_id;
$$;

create or replace function hb_recent_items(p_shop_id text, p_limit integer default 5)
returns table (
  id         text,
  name       text,
  pack       text,
  group_name text,
  updated_at timestamp
)
language sql
stable
as $$
  select i.id, i.name, i.pack, g.name, i."updatedAt"
  from "Item" i
  left join "Group" g on g.id = i."groupId"
  where i."shopId" = p_shop_id
  order by i."updatedAt" desc
  limit p_limit;
$$;

-- ---------------------------------------------------------------------------
-- Items
-- ---------------------------------------------------------------------------

create or replace function hb_items_list(p_shop_id text, p_search text default '')
returns table (
  id           text,
  name         text,
  pack         text,
  location     text,
  manufacturer text,
  description  text,
  group_id     text,
  group_name   text,
  updated_at   timestamp
)
language sql
stable
as $$
  select
    i.id, i.name, i.pack, i.location, i.manufacturer, i.description,
    i."groupId", g.name, i."updatedAt"
  from "Item" i
  left join "Group" g on g.id = i."groupId"
  where i."shopId" = p_shop_id
    and (
      coalesce(p_search, '') = ''
      or i.name ilike '%' || p_search || '%'
      or coalesce(i.manufacturer, '') ilike '%' || p_search || '%'
      or coalesce(g.name, '') ilike '%' || p_search || '%'
    )
  order by i.name asc;
$$;

create or replace function hb_item_get(p_shop_id text, p_id text)
returns table (
  id           text,
  name         text,
  pack         text,
  location     text,
  manufacturer text,
  description  text,
  group_id     text,
  group_name   text,
  updated_at   timestamp
)
language sql
stable
as $$
  select
    i.id, i.name, i.pack, i.location, i.manufacturer, i.description,
    i."groupId", g.name, i."updatedAt"
  from "Item" i
  left join "Group" g on g.id = i."groupId"
  where i."shopId" = p_shop_id
    and i.id = p_id
  limit 1;
$$;

create or replace function hb_item_save(
  p_shop_id      text,
  p_id           text,
  p_name         text,
  p_pack         text,
  p_location     text,
  p_manufacturer text,
  p_description  text,
  p_group_id     text
)
returns jsonb
language plpgsql
as $$
declare
  v_id          text := nullif(btrim(coalesce(p_id, '')), '');
  v_name        text := btrim(coalesce(p_name, ''));
  v_group_id    text;
begin
  if v_name = '' then
    return jsonb_build_object('ok', false, 'code', 'name_required');
  end if;

  -- A group from another tenant, or the wrong domain, is ignored.
  select g.id into v_group_id
  from "Group" g
  where g.id = nullif(btrim(coalesce(p_group_id, '')), '')
    and g."shopId" = p_shop_id
    and g.domain = 'ITEM';

  if v_id is null then
    insert into "Item"
      (id, "shopId", name, pack, location, manufacturer, description, "groupId", "updatedAt")
    values
      (gen_random_uuid()::text, p_shop_id, v_name,
       nullif(btrim(coalesce(p_pack, '')), ''),
       nullif(btrim(coalesce(p_location, '')), ''),
       nullif(btrim(coalesce(p_manufacturer, '')), ''),
       nullif(btrim(coalesce(p_description, '')), ''),
       v_group_id, now())
    returning id into v_id;
  else
    update "Item" set
      name         = v_name,
      pack         = nullif(btrim(coalesce(p_pack, '')), ''),
      location     = nullif(btrim(coalesce(p_location, '')), ''),
      manufacturer = nullif(btrim(coalesce(p_manufacturer, '')), ''),
      description  = nullif(btrim(coalesce(p_description, '')), ''),
      "groupId"    = v_group_id,
      "updatedAt"  = now()
    where id = v_id
      and "shopId" = p_shop_id;

    if not found then
      return jsonb_build_object('ok', false, 'code', 'not_found');
    end if;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'duplicate_name');
end;
$$;

create or replace function hb_item_delete(p_shop_id text, p_id text)
returns jsonb
language plpgsql
as $$
begin
  delete from "Item"
  where id = p_id
    and "shopId" = p_shop_id;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Groups
-- ---------------------------------------------------------------------------

create or replace function hb_groups_list(p_shop_id text)
returns table (
  id            text,
  name          text,
  description   text,
  domain        text,
  item_count    integer,
  account_count integer
)
language sql
stable
as $$
  select
    g.id,
    g.name,
    g.description,
    g.domain::text,
    (select count(*)::integer from "Item" i
      where i."groupId" = g.id and i."shopId" = g."shopId"),
    (select count(*)::integer from "Account" a
      where a."groupId" = g.id and a."shopId" = g."shopId")
  from "Group" g
  where g."shopId" = p_shop_id
  order by g.domain asc, g.name asc;
$$;

create or replace function hb_group_get(p_shop_id text, p_id text)
returns table (
  id          text,
  name        text,
  description text,
  domain      text
)
language sql
stable
as $$
  select g.id, g.name, g.description, g.domain::text
  from "Group" g
  where g."shopId" = p_shop_id
    and g.id = p_id
  limit 1;
$$;

create or replace function hb_group_save(
  p_shop_id     text,
  p_id          text,
  p_name        text,
  p_description text,
  p_domain      text
)
returns jsonb
language plpgsql
as $$
declare
  v_id      text := nullif(btrim(coalesce(p_id, '')), '');
  v_name    text := btrim(coalesce(p_name, ''));
  v_domain  "EntityDomain";
begin
  if v_name = '' then
    return jsonb_build_object('ok', false, 'code', 'name_required');
  end if;

  if upper(coalesce(p_domain, '')) not in ('CUSTOMER', 'DISTRIBUTOR', 'ITEM') then
    return jsonb_build_object('ok', false, 'code', 'bad_domain');
  end if;
  v_domain := upper(p_domain)::"EntityDomain";

  if v_id is null then
    insert into "Group" (id, "shopId", name, description, domain, "updatedAt")
    values (gen_random_uuid()::text, p_shop_id, v_name,
            nullif(btrim(coalesce(p_description, '')), ''), v_domain, now())
    returning id into v_id;
  else
    update "Group" set
      name        = v_name,
      description = nullif(btrim(coalesce(p_description, '')), ''),
      domain      = v_domain,
      "updatedAt" = now()
    where id = v_id
      and "shopId" = p_shop_id;

    if not found then
      return jsonb_build_object('ok', false, 'code', 'not_found');
    end if;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'duplicate_name');
end;
$$;

create or replace function hb_group_delete(p_shop_id text, p_id text)
returns jsonb
language plpgsql
as $$
begin
  -- Item.groupId / Account.groupId are ON DELETE SET NULL, GroupDetail cascades.
  delete from "Group"
  where id = p_id
    and "shopId" = p_shop_id;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Accounts (customers and distributors)
-- ---------------------------------------------------------------------------

create or replace function hb_accounts_list(
  p_shop_id text,
  p_kind    text default 'all',
  p_search  text default ''
)
returns table (
  id           text,
  code         text,
  salutation   text,
  first_name   text,
  middle_name  text,
  last_name    text,
  parent       text,
  group_id     text,
  group_name   text,
  is_customer  boolean,
  status       integer,
  website      text,
  memo         text,
  updated_at   timestamp,
  phone        text,
  mobile       text,
  email        text
)
language sql
stable
as $$
  select
    a.id, a.code, a.salutation, a."firstName", a."middleName", a."lastName",
    a.parent, a."groupId", g.name, a."isCustomer", a.status, a.website, a.memo,
    a."updatedAt", c.phone, c.mobile, c.email
  from "Account" a
  left join "Group" g on g.id = a."groupId"
  left join lateral (
    select ad.id
    from "Address" ad
    where ad."shopId" = a."shopId"
      and ad."entityId" = a.id
    order by ad."sortOrder" asc, ad.id asc
    limit 1
  ) ad on true
  left join lateral (
    select cc.phone, cc.mobile, cc.email
    from "ContactCommunication" cc
    where cc."shopId" = a."shopId"
      and cc."addressId" = ad.id
    order by cc.id asc
    limit 1
  ) c on true
  where a."shopId" = p_shop_id
    and (
      coalesce(p_kind, 'all') = 'all'
      or (p_kind = 'customer' and a."isCustomer")
      or (p_kind = 'distributor' and not a."isCustomer")
    )
    and (
      coalesce(p_search, '') = ''
      or a.code ilike '%' || p_search || '%'
      or coalesce(a."firstName", '') ilike '%' || p_search || '%'
      or coalesce(a."lastName", '') ilike '%' || p_search || '%'
      or coalesce(a.parent, '') ilike '%' || p_search || '%'
      or coalesce(g.name, '') ilike '%' || p_search || '%'
    )
  order by a."isCustomer" desc, a.code asc;
$$;

create or replace function hb_accounts_counts(p_shop_id text)
returns table (
  customers    integer,
  distributors integer
)
language sql
stable
as $$
  select
    count(*) filter (where a."isCustomer")::integer,
    count(*) filter (where not a."isCustomer")::integer
  from "Account" a
  where a."shopId" = p_shop_id;
$$;

create or replace function hb_account_get(p_shop_id text, p_id text)
returns table (
  id          text,
  code        text,
  salutation  text,
  first_name  text,
  middle_name text,
  last_name   text,
  parent      text,
  group_id    text,
  group_name  text,
  is_customer boolean,
  status      integer,
  website     text,
  memo        text,
  updated_at  timestamp,
  phone       text,
  mobile      text,
  email       text,
  address1    text,
  city        text,
  state       text,
  zip         text
)
language sql
stable
as $$
  select
    a.id, a.code, a.salutation, a."firstName", a."middleName", a."lastName",
    a.parent, a."groupId", g.name, a."isCustomer", a.status, a.website, a.memo,
    a."updatedAt", c.phone, c.mobile, c.email,
    ad.address1, ad.city, ad.state, ad.zip
  from "Account" a
  left join "Group" g on g.id = a."groupId"
  left join lateral (
    select ad.id, ad.address1, ad.city, ad.state, ad.zip
    from "Address" ad
    where ad."shopId" = a."shopId"
      and ad."entityId" = a.id
    order by ad."sortOrder" asc, ad.id asc
    limit 1
  ) ad on true
  left join lateral (
    select cc.phone, cc.mobile, cc.email
    from "ContactCommunication" cc
    where cc."shopId" = a."shopId"
      and cc."addressId" = ad.id
    order by cc.id asc
    limit 1
  ) c on true
  where a."shopId" = p_shop_id
    and a.id = p_id
  limit 1;
$$;

create or replace function hb_account_save(
  p_shop_id     text,
  p_id          text,
  p_type        text,
  p_code        text,
  p_salutation  text,
  p_first_name  text,
  p_middle_name text,
  p_last_name   text,
  p_parent      text,
  p_group_id    text,
  p_status      integer,
  p_phone       text,
  p_mobile      text,
  p_email       text,
  p_website     text,
  p_address1    text,
  p_city        text,
  p_state       text,
  p_zip         text,
  p_memo        text
)
returns jsonb
language plpgsql
as $$
declare
  v_id          text := nullif(btrim(coalesce(p_id, '')), '');
  v_type        text := upper(btrim(coalesce(p_type, '')));
  v_is_customer boolean;
  v_entity_type integer;
  v_domain      "EntityDomain";
  v_first       text := btrim(coalesce(p_first_name, ''));
  v_last        text := btrim(coalesce(p_last_name, ''));
  v_code        text := btrim(coalesce(p_code, ''));
  v_group_id    text;
  v_prefix      text;
  v_next        integer;
  v_guard       integer := 0;
  v_address_id  text;
  v_comm_id     text;
begin
  if v_type not in ('CUSTOMER', 'DISTRIBUTOR') then
    return jsonb_build_object('ok', false, 'code', 'bad_type');
  end if;

  if v_first = '' or v_last = '' then
    return jsonb_build_object('ok', false, 'code', 'name_required');
  end if;

  v_is_customer := v_type = 'CUSTOMER';
  v_entity_type := case when v_is_customer then 1 else 2 end;
  v_domain      := v_type::"EntityDomain";

  -- A group from another tenant, or the wrong domain, is ignored.
  select g.id into v_group_id
  from "Group" g
  where g.id = nullif(btrim(coalesce(p_group_id, '')), '')
    and g."shopId" = p_shop_id
    and g.domain = v_domain;

  -- Legacy fallback: ALL CUSTOMERS / ALL DISTRIBUTORS.
  if v_group_id is null then
    select g.id into v_group_id
    from "Group" g
    where g."shopId" = p_shop_id
      and g.domain = v_domain
      and g.name = case when v_is_customer then 'ALL CUSTOMERS' else 'ALL DISTRIBUTORS' end
    limit 1;
  end if;

  -- Legacy Account_ID was typed by hand; the web app proposes C-0001 / D-0001.
  if v_code = '' then
    v_prefix := case when v_is_customer then 'C' else 'D' end;
    select count(*)::integer + 1 into v_next
    from "Account" a
    where a."shopId" = p_shop_id
      and a."isCustomer" = v_is_customer;

    loop
      v_code := v_prefix || '-' || lpad(v_next::text, 4, '0');
      exit when not exists (
        select 1 from "Account" a
        where a."shopId" = p_shop_id and a.code = v_code
      );
      v_next := v_next + 1;
      v_guard := v_guard + 1;
      if v_guard > 5000 then
        return jsonb_build_object('ok', false, 'code', 'code_exhausted');
      end if;
    end loop;
  end if;

  if v_id is null then
    insert into "Account"
      (id, "shopId", code, salutation, "firstName", "middleName", "lastName",
       parent, "groupId", "isCustomer", status, website, memo, "updatedAt")
    values
      (gen_random_uuid()::text, p_shop_id, v_code,
       nullif(btrim(coalesce(p_salutation, '')), ''),
       v_first,
       nullif(btrim(coalesce(p_middle_name, '')), ''),
       v_last,
       nullif(btrim(coalesce(p_parent, '')), ''),
       v_group_id, v_is_customer, coalesce(p_status, 1),
       nullif(btrim(coalesce(p_website, '')), ''),
       nullif(btrim(coalesce(p_memo, '')), ''),
       now())
    returning id into v_id;
  else
    update "Account" set
      code         = v_code,
      salutation   = nullif(btrim(coalesce(p_salutation, '')), ''),
      "firstName"  = v_first,
      "middleName" = nullif(btrim(coalesce(p_middle_name, '')), ''),
      "lastName"   = v_last,
      parent       = nullif(btrim(coalesce(p_parent, '')), ''),
      "groupId"    = v_group_id,
      "isCustomer" = v_is_customer,
      status       = coalesce(p_status, 1),
      website      = nullif(btrim(coalesce(p_website, '')), ''),
      memo         = nullif(btrim(coalesce(p_memo, '')), ''),
      "updatedAt"  = now()
    where id = v_id
      and "shopId" = p_shop_id;

    if not found then
      return jsonb_build_object('ok', false, 'code', 'not_found');
    end if;
  end if;

  -- One address and one communication per account.
  select ad.id into v_address_id
  from "Address" ad
  where ad."shopId" = p_shop_id
    and ad."entityId" = v_id
  order by ad."sortOrder" asc, ad.id asc
  limit 1;

  if v_address_id is null then
    insert into "Address"
      (id, "shopId", "entityId", "entityType", address1, city, state, zip, "updatedAt")
    values
      (gen_random_uuid()::text, p_shop_id, v_id, v_entity_type,
       nullif(btrim(coalesce(p_address1, '')), ''),
       nullif(btrim(coalesce(p_city, '')), ''),
       nullif(btrim(coalesce(p_state, '')), ''),
       nullif(btrim(coalesce(p_zip, '')), ''),
       now())
    returning id into v_address_id;
  else
    update "Address" set
      "entityType" = v_entity_type,
      address1     = nullif(btrim(coalesce(p_address1, '')), ''),
      city         = nullif(btrim(coalesce(p_city, '')), ''),
      state        = nullif(btrim(coalesce(p_state, '')), ''),
      zip          = nullif(btrim(coalesce(p_zip, '')), ''),
      "updatedAt"  = now()
    where id = v_address_id;
  end if;

  select cc.id into v_comm_id
  from "ContactCommunication" cc
  where cc."shopId" = p_shop_id
    and cc."addressId" = v_address_id
  order by cc.id asc
  limit 1;

  if v_comm_id is null then
    insert into "ContactCommunication"
      (id, "shopId", "addressId", phone, mobile, email, web, "updatedAt")
    values
      (gen_random_uuid()::text, p_shop_id, v_address_id,
       nullif(btrim(coalesce(p_phone, '')), ''),
       nullif(btrim(coalesce(p_mobile, '')), ''),
       nullif(btrim(coalesce(p_email, '')), ''),
       nullif(btrim(coalesce(p_website, '')), ''),
       now());
  else
    update "ContactCommunication" set
      phone       = nullif(btrim(coalesce(p_phone, '')), ''),
      mobile      = nullif(btrim(coalesce(p_mobile, '')), ''),
      email       = nullif(btrim(coalesce(p_email, '')), ''),
      web         = nullif(btrim(coalesce(p_website, '')), ''),
      "updatedAt" = now()
    where id = v_comm_id;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'duplicate_code');
end;
$$;

create or replace function hb_account_delete(p_shop_id text, p_id text)
returns jsonb
language plpgsql
as $$
declare
  v_code     text;
  v_invoices integer := 0;
  v_bills    integer := 0;
begin
  select a.code into v_code
  from "Account" a
  where a.id = p_id
    and a."shopId" = p_shop_id;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  select count(*)::integer into v_invoices
  from "Invoice" v
  where v."shopId" = p_shop_id and v."accountId" = p_id;

  select count(*)::integer into v_bills
  from "Bill" b
  where b."shopId" = p_shop_id and b."accountId" = p_id;

  if v_invoices > 0 or v_bills > 0 then
    return jsonb_build_object(
      'ok', false,
      'code', 'in_use',
      'account_code', v_code,
      'invoices', v_invoices,
      'bills', v_bills
    );
  end if;

  -- The polymorphic address link has no foreign key, so clean it up first.
  delete from "ContactCommunication" cc
  using "Address" ad
  where cc."addressId" = ad.id
    and ad."shopId" = p_shop_id
    and ad."entityId" = p_id;

  delete from "Address"
  where "shopId" = p_shop_id
    and "entityId" = p_id;

  delete from "Account"
  where id = p_id
    and "shopId" = p_shop_id;

  return jsonb_build_object('ok', true);
end;
$$;
