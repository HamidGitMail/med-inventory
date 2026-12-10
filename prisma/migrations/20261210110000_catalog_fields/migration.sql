-- Account credit period and opening date; item barcode and reorder level.
-- Functions whose return shape or parameters change are dropped and recreated.

alter table "Account" add column if not exists "creditDays" integer not null default 0;
alter table "Account" add column if not exists "openingDate" timestamp(3);

alter table "Item" add column if not exists barcode text;
alter table "Item" add column if not exists "reorderLevel" numeric(18, 3);
create unique index if not exists "Item_shopId_barcode_key" on "Item" ("shopId", barcode);

drop function if exists hb_account_get(text, text);
create or replace function hb_account_get(p_shop_id text, p_id text)
returns table(
  id text, code text, salutation text, first_name text, middle_name text, last_name text,
  parent text, group_id text, group_name text, is_customer boolean, status integer,
  website text, memo text, updated_at timestamp, phone text, mobile text, email text,
  opening_balance numeric, address1 text, city text, state text, zip text,
  license_number text, gst_tin_number text, cst_number text, credit_days integer, opening_date timestamp
) language sql stable as $$
  select
    a.id, a.code, a.salutation, a."firstName", a."middleName", a."lastName",
    a.parent, a."groupId", g.name, a."isCustomer", a.status, a.website, a.memo,
    a."updatedAt", c.phone, c.mobile, c.email,
    a."openingBalance",
    ad.address1, ad.city, ad.state, ad.zip,
    a."licenseNumber", a."gstTinNumber", a."cstNumber", a."creditDays", a."openingDate"
  from "Account" a
  left join "Group" g on g.id = a."groupId"
  left join lateral (select ad.* from "Address" ad where ad."shopId"=a."shopId" and ad."entityId"=a.id order by ad."sortOrder" asc, ad.id asc limit 1) ad on true
  left join lateral (select cc.* from "ContactCommunication" cc where cc."shopId"=a."shopId" and cc."addressId"=ad.id order by cc.id asc limit 1) c on true
  where a."shopId" = p_shop_id and a.id = p_id;
$$;

drop function if exists hb_account_save(text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,text,text,text,text,numeric);
create or replace function hb_account_save(
  p_shop_id text, p_id text, p_type text, p_code text, p_salutation text,
  p_first_name text, p_middle_name text, p_last_name text, p_parent text,
  p_group_id text, p_status integer, p_phone text, p_mobile text, p_email text,
  p_website text, p_address1 text, p_city text, p_state text, p_zip text, p_memo text,
  p_opening_balance numeric default 0,
  p_license_number text default null, p_gst_tin text default null, p_cst text default null,
  p_credit_days integer default 0, p_opening_date date default null
)
returns jsonb language plpgsql as $$
declare
  v_id          text := nullif(btrim(coalesce(p_id, '')), '');
  v_type        text := upper(btrim(coalesce(p_type, '')));
  v_is_customer boolean;
  v_old_is_customer boolean;
  v_old_opening numeric := 0;
  v_available   numeric := 0;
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
  v_opening     numeric := round(greatest(coalesce(p_opening_balance,0),0),2);
  v_credit_days integer := greatest(coalesce(p_credit_days, 0), 0);
  v_open_date   timestamp := p_opening_date::timestamp;
begin
  if v_type not in ('CUSTOMER', 'DISTRIBUTOR') then return jsonb_build_object('ok', false, 'code', 'bad_type'); end if;
  if v_first = '' or v_last = '' then return jsonb_build_object('ok', false, 'code', 'name_required'); end if;

  v_is_customer := v_type = 'CUSTOMER';
  v_old_is_customer := v_is_customer;
  v_entity_type := case when v_is_customer then 1 else 2 end;
  v_domain := v_type::"EntityDomain";

  if v_id is not null then
    select coalesce(a."openingBalance", 0), a."isCustomer",
           case when a."isCustomer" then coalesce(a."retainerAvailable",0) else coalesce(a."creditAvailable",0) end
      into v_old_opening, v_old_is_customer, v_available
    from "Account" a where a.id = v_id and a."shopId" = p_shop_id;
  end if;

  if v_old_is_customer = v_is_customer then
    if v_opening < v_old_opening - 0.005 and (v_old_opening - v_opening) > v_available + 0.005 then
      return jsonb_build_object('ok', false, 'code', 'opening_in_use');
    end if;
  else
    if v_old_opening > 0.005 and v_old_opening > v_available + 0.005 then
      return jsonb_build_object('ok', false, 'code', 'opening_in_use');
    end if;
  end if;

  select g.id into v_group_id from "Group" g
  where g.id = nullif(btrim(coalesce(p_group_id, '')), '') and g."shopId" = p_shop_id and g.domain = v_domain;
  if v_group_id is null then
    select g.id into v_group_id from "Group" g
    where g."shopId" = p_shop_id and g.domain = v_domain
      and g.name = case when v_is_customer then 'ALL CUSTOMERS' else 'ALL DISTRIBUTORS' end
    limit 1;
  end if;

  if v_code = '' then
    v_prefix := case when v_is_customer then 'C' else 'D' end;
    select count(*)::integer + 1 into v_next from "Account" a where a."shopId" = p_shop_id and a."isCustomer" = v_is_customer;
    loop
      v_code := v_prefix || '-' || lpad(v_next::text, 4, '0');
      exit when not exists (select 1 from "Account" a where a."shopId" = p_shop_id and a.code = v_code);
      v_next := v_next + 1; v_guard := v_guard + 1;
      if v_guard > 5000 then return jsonb_build_object('ok', false, 'code', 'code_exhausted'); end if;
    end loop;
  end if;

  if v_id is null then
    insert into "Account"(id,"shopId",code,salutation,"firstName","middleName","lastName",parent,"groupId","isCustomer",status,website,memo,"openingBalance","updatedAt","licenseNumber","gstTinNumber","cstNumber","creditDays","openingDate")
    values (gen_random_uuid()::text,p_shop_id,v_code,
      nullif(btrim(coalesce(p_salutation,'')),''),v_first,nullif(btrim(coalesce(p_middle_name,'')),''),v_last,
      nullif(btrim(coalesce(p_parent,'')),''),v_group_id,v_is_customer,coalesce(p_status,1),
      nullif(btrim(coalesce(p_website,'')),''),nullif(btrim(coalesce(p_memo,'')),''),v_opening,now(),
      nullif(btrim(coalesce(p_license_number,'')),''),nullif(btrim(coalesce(p_gst_tin,'')),''),nullif(btrim(coalesce(p_cst,'')),''),
      v_credit_days,v_open_date)
    returning id into v_id;
  else
    update "Account" set
      code=v_code,
      salutation=nullif(btrim(coalesce(p_salutation,'')),''),
      "firstName"=v_first,
      "middleName"=nullif(btrim(coalesce(p_middle_name,'')),''),
      "lastName"=v_last,
      parent=nullif(btrim(coalesce(p_parent,'')),''),
      "groupId"=v_group_id,
      "isCustomer"=v_is_customer,
      status=coalesce(p_status,1),
      website=nullif(btrim(coalesce(p_website,'')),''),
      memo=nullif(btrim(coalesce(p_memo,'')),''),
      "openingBalance"=v_opening,
      "licenseNumber"=nullif(btrim(coalesce(p_license_number,'')),''),
      "gstTinNumber"=nullif(btrim(coalesce(p_gst_tin,'')),''),
      "cstNumber"=nullif(btrim(coalesce(p_cst,'')),''),
      "creditDays"=v_credit_days,
      "openingDate"=v_open_date,
      "updatedAt"=now()
    where id=v_id and "shopId"=p_shop_id;
    if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  end if;

  if v_old_is_customer = v_is_customer then
    if v_is_customer then
      update "Account" set "retainerAvailable" = greatest(round("retainerAvailable" + (v_opening - v_old_opening), 2), 0), "updatedAt"=now()
      where id=v_id and "shopId"=p_shop_id;
    else
      update "Account" set "creditAvailable" = greatest(round("creditAvailable" + (v_opening - v_old_opening), 2), 0), "updatedAt"=now()
      where id=v_id and "shopId"=p_shop_id;
    end if;
  else
    if v_old_is_customer then
      update "Account" set "retainerAvailable" = greatest(round("retainerAvailable" - v_old_opening, 2), 0), "updatedAt"=now()
      where id=v_id and "shopId"=p_shop_id;
    else
      update "Account" set "creditAvailable" = greatest(round("creditAvailable" - v_old_opening, 2), 0), "updatedAt"=now()
      where id=v_id and "shopId"=p_shop_id;
    end if;
    if v_is_customer then
      update "Account" set "retainerAvailable" = greatest(round("retainerAvailable" + v_opening, 2), 0), "updatedAt"=now()
      where id=v_id and "shopId"=p_shop_id;
    else
      update "Account" set "creditAvailable" = greatest(round("creditAvailable" + v_opening, 2), 0), "updatedAt"=now()
      where id=v_id and "shopId"=p_shop_id;
    end if;
  end if;

  select ad.id into v_address_id from "Address" ad where ad."shopId"=p_shop_id and ad."entityId"=v_id order by ad."sortOrder" asc, ad.id asc limit 1;
  if v_address_id is null then
    insert into "Address"(id,"shopId","entityId","entityType",address1,city,state,zip,"updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_id,v_entity_type,nullif(btrim(coalesce(p_address1,'')),''),nullif(btrim(coalesce(p_city,'')),''),nullif(btrim(coalesce(p_state,'')),''),nullif(btrim(coalesce(p_zip,'')),''),now())
    returning id into v_address_id;
  else
    update "Address" set "entityType"=v_entity_type,address1=nullif(btrim(coalesce(p_address1,'')),''),city=nullif(btrim(coalesce(p_city,'')),''),state=nullif(btrim(coalesce(p_state,'')),''),zip=nullif(btrim(coalesce(p_zip,'')),''),"updatedAt"=now() where id=v_address_id;
  end if;

  select cc.id into v_comm_id from "ContactCommunication" cc where cc."shopId"=p_shop_id and cc."addressId"=v_address_id order by cc.id asc limit 1;
  if v_comm_id is null then
    insert into "ContactCommunication"(id,"shopId","addressId",phone,mobile,email,web,"updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_address_id,nullif(btrim(coalesce(p_phone,'')),''),nullif(btrim(coalesce(p_mobile,'')),''),nullif(btrim(coalesce(p_email,'')),''),nullif(btrim(coalesce(p_website,'')),''),now());
  else
    update "ContactCommunication" set phone=nullif(btrim(coalesce(p_phone,'')),''),mobile=nullif(btrim(coalesce(p_mobile,'')),''),email=nullif(btrim(coalesce(p_email,'')),''),web=nullif(btrim(coalesce(p_website,'')),''),"updatedAt"=now() where id=v_comm_id;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_id);
  return jsonb_build_object('ok', true, 'id', v_id, 'code', v_code);
end;
$$;

drop function if exists hb_items_list(text, text);
create or replace function hb_items_list(p_shop_id text, p_search text default '')
returns table (
  id text, name text, pack text, location text, manufacturer text, description text,
  group_id text, group_name text, updated_at timestamp, barcode text, reorder_level numeric
)
language sql stable as $$
  select
    i.id, i.name, i.pack, i.location, i.manufacturer, i.description,
    i."groupId", g.name, i."updatedAt", i.barcode, i."reorderLevel"
  from "Item" i
  left join "Group" g on g.id = i."groupId"
  where i."shopId" = p_shop_id
    and (
      coalesce(p_search, '') = ''
      or i.name ilike '%' || p_search || '%'
      or coalesce(i.manufacturer, '') ilike '%' || p_search || '%'
      or coalesce(g.name, '') ilike '%' || p_search || '%'
      or coalesce(i.barcode, '') ilike '%' || p_search || '%'
    )
  order by i.name asc;
$$;

drop function if exists hb_item_get(text, text);
create or replace function hb_item_get(p_shop_id text, p_id text)
returns table (
  id text, name text, pack text, location text, manufacturer text, description text,
  group_id text, group_name text, updated_at timestamp, barcode text, reorder_level numeric
)
language sql stable as $$
  select
    i.id, i.name, i.pack, i.location, i.manufacturer, i.description,
    i."groupId", g.name, i."updatedAt", i.barcode, i."reorderLevel"
  from "Item" i
  left join "Group" g on g.id = i."groupId"
  where i."shopId" = p_shop_id and i.id = p_id
  limit 1;
$$;

drop function if exists hb_item_save(text,text,text,text,text,text,text,text);
create or replace function hb_item_save(
  p_shop_id      text,
  p_id           text,
  p_name         text,
  p_pack         text,
  p_location     text,
  p_manufacturer text,
  p_description  text,
  p_group_id     text,
  p_barcode      text default null,
  p_reorder_level numeric default null
)
returns jsonb
language plpgsql
as $$
declare
  v_id       text := nullif(btrim(coalesce(p_id, '')), '');
  v_name     text := btrim(coalesce(p_name, ''));
  v_group_id text;
  v_barcode  text := nullif(btrim(coalesce(p_barcode, '')), '');
begin
  if v_name = '' then
    return jsonb_build_object('ok', false, 'code', 'name_required');
  end if;

  select g.id into v_group_id
  from "Group" g
  where g.id = nullif(btrim(coalesce(p_group_id, '')), '')
    and g."shopId" = p_shop_id
    and g.domain = 'ITEM';

  if v_barcode is not null and exists (
    select 1 from "Item" i
    where i."shopId" = p_shop_id and i.barcode = v_barcode and i.id is distinct from v_id
  ) then
    return jsonb_build_object('ok', false, 'code', 'duplicate_barcode');
  end if;

  if v_id is null then
    insert into "Item"
      (id, "shopId", name, pack, location, manufacturer, description, "groupId", barcode, "reorderLevel", "updatedAt")
    values
      (gen_random_uuid()::text, p_shop_id, v_name,
       nullif(btrim(coalesce(p_pack, '')), ''),
       nullif(btrim(coalesce(p_location, '')), ''),
       nullif(btrim(coalesce(p_manufacturer, '')), ''),
       nullif(btrim(coalesce(p_description, '')), ''),
       v_group_id, v_barcode, greatest(p_reorder_level, 0), now())
    returning id into v_id;
  else
    update "Item" set
      name         = v_name,
      pack         = nullif(btrim(coalesce(p_pack, '')), ''),
      location     = nullif(btrim(coalesce(p_location, '')), ''),
      manufacturer = nullif(btrim(coalesce(p_manufacturer, '')), ''),
      description  = nullif(btrim(coalesce(p_description, '')), ''),
      "groupId"    = v_group_id,
      barcode      = v_barcode,
      "reorderLevel" = greatest(p_reorder_level, 0),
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
