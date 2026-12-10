-- Show retainer/credit in the accounts list, and guard opening-balance reductions
-- so an opening that has already been used (applied/refunded) cannot be pulled back.

drop function if exists hb_accounts_list(text, text, text);
create or replace function hb_accounts_list(p_shop_id text, p_kind text default 'all', p_search text default '')
returns table(
  id text, code text, salutation text, first_name text, middle_name text, last_name text,
  parent text, group_id text, group_name text, is_customer boolean, status integer,
  website text, memo text, updated_at timestamp, phone text, mobile text, email text,
  opening_balance numeric, retainer_available numeric, credit_available numeric, balance numeric
)
language sql stable as $$
  select
    a.id, a.code, a.salutation, a."firstName", a."middleName", a."lastName",
    a.parent, a."groupId", g.name, a."isCustomer", a.status, a.website, a.memo,
    a."updatedAt", c.phone, c.mobile, c.email,
    a."openingBalance", a."retainerAvailable", a."creditAvailable", a.balance
  from "Account" a
  left join "Group" g on g.id = a."groupId"
  left join lateral (
    select ad.id from "Address" ad
    where ad."shopId" = a."shopId" and ad."entityId" = a.id
    order by ad."sortOrder" asc, ad.id asc limit 1
  ) ad on true
  left join lateral (
    select cc.phone, cc.mobile, cc.email
    from "ContactCommunication" cc
    where cc."shopId" = a."shopId" and cc."addressId" = ad.id
    order by cc.id asc limit 1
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

create or replace function hb_account_save(
  p_shop_id text, p_id text, p_type text, p_code text, p_salutation text,
  p_first_name text, p_middle_name text, p_last_name text, p_parent text,
  p_group_id text, p_status integer, p_phone text, p_mobile text, p_email text,
  p_website text, p_address1 text, p_city text, p_state text, p_zip text, p_memo text,
  p_opening_balance numeric default 0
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
begin
  if v_type not in ('CUSTOMER', 'DISTRIBUTOR') then return jsonb_build_object('ok', false, 'code', 'bad_type'); end if;
  if v_first = '' or v_last = '' then return jsonb_build_object('ok', false, 'code', 'name_required'); end if;

  v_is_customer := v_type = 'CUSTOMER';
  v_old_is_customer := v_is_customer;
  v_entity_type := case when v_is_customer then 1 else 2 end;
  v_domain := v_type::"EntityDomain";

  -- Read the previous opening so an edit adjusts the retainer/credit by the difference
  -- instead of adding the amount again.
  if v_id is not null then
    select coalesce(a."openingBalance", 0), a."isCustomer",
           case when a."isCustomer" then coalesce(a."retainerAvailable",0) else coalesce(a."creditAvailable",0) end
      into v_old_opening, v_old_is_customer, v_available
    from "Account" a where a.id = v_id and a."shopId" = p_shop_id;
  end if;

  -- Do not allow reducing/removing an opening that has already been used.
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
    insert into "Account"(id,"shopId",code,salutation,"firstName","middleName","lastName",parent,"groupId","isCustomer",status,website,memo,"openingBalance","updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_code,
      nullif(btrim(coalesce(p_salutation,'')),''),v_first,nullif(btrim(coalesce(p_middle_name,'')),''),v_last,
      nullif(btrim(coalesce(p_parent,'')),''),v_group_id,v_is_customer,coalesce(p_status,1),
      nullif(btrim(coalesce(p_website,'')),''),nullif(btrim(coalesce(p_memo,'')),''),v_opening,now())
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
      "updatedAt"=now()
    where id=v_id and "shopId"=p_shop_id;
    if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  end if;

  -- Opening is an advance: put it in the customer's retainer or the distributor's credit.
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
