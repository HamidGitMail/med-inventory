-- Restore hb_account_save after 20261218100000_gap_analysis_fixes.
-- That migration redefined the function with retainerBalance/creditBalance,
-- but the Account model uses retainerAvailable/creditAvailable (see schema.prisma).
-- No data is rewritten; only the stored function is replaced.

drop function if exists hb_account_save(text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,text,text,text,text,numeric,text,text,text,integer,date,text);
create or replace function hb_account_save(
  p_shop_id text, p_id text, p_type text, p_code text, p_salutation text,
  p_first_name text, p_middle_name text, p_last_name text, p_parent text,
  p_group_id text, p_status integer, p_phone text, p_mobile text, p_email text,
  p_website text, p_address1 text, p_city text, p_state text, p_zip text, p_memo text,
  p_opening_balance numeric default 0,
  p_license_number text default null, p_gst_tin text default null, p_cst text default null,
  p_credit_days integer default 0, p_opening_date date default null,
  p_state_code text default null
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
  if v_first = '' or v_last = '' then
    return jsonb_build_object('ok', false, 'code', 'name_required');
  end if;
  if v_type = 'CUSTOMER' then v_is_customer := true; v_entity_type := 0; v_prefix := 'C-';
  elsif v_type = 'DISTRIBUTOR' then v_is_customer := false; v_entity_type := 1; v_prefix := 'D-';
  else return jsonb_build_object('ok', false, 'code', 'invalid_type');
  end if;
  v_group_id := nullif(btrim(coalesce(p_group_id, '')), '');

  if v_id is not null then
    select a."isCustomer", a."openingBalance"
      into v_old_is_customer, v_old_opening
      from "Account" a where a."shopId" = p_shop_id and a.id = v_id;
    if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
    if v_old_is_customer is distinct from v_is_customer then
      return jsonb_build_object('ok', false, 'code', 'type_change');
    end if;
    if v_code <> '' and exists(
      select 1 from "Account" x where x."shopId" = p_shop_id and lower(x.code) = lower(v_code) and x.id <> v_id
    ) then
      return jsonb_build_object('ok', false, 'code', 'duplicate_code');
    end if;
    update "Account" set
      code          = case when v_code = '' then code else v_code end,
      salutation    = nullif(btrim(p_salutation), ''),
      "firstName"   = v_first,
      "middleName"  = nullif(btrim(p_middle_name), ''),
      "lastName"    = v_last,
      parent        = nullif(btrim(p_parent), ''),
      "groupId"     = v_group_id,
      status        = p_status,
      website       = nullif(btrim(p_website), ''),
      memo          = nullif(btrim(p_memo), ''),
      "openingBalance" = v_opening,
      "licenseNumber"  = nullif(btrim(p_license_number), ''),
      "gstTinNumber"   = nullif(btrim(p_gst_tin), ''),
      "cstNumber"      = nullif(btrim(p_cst), ''),
      "creditDays"     = v_credit_days,
      "openingDate"    = v_open_date,
      "stateCode"      = nullif(btrim(p_state_code), ''),
      "updatedAt"      = now()
    where "shopId" = p_shop_id and id = v_id;
    if v_opening is distinct from v_old_opening then
      v_available := v_opening - v_old_opening;
      if v_is_customer then
        update "Account" set "retainerAvailable" = greatest("retainerAvailable" + v_available, 0) where "shopId" = p_shop_id and id = v_id;
      else
        update "Account" set "creditAvailable" = greatest("creditAvailable" + v_available, 0) where "shopId" = p_shop_id and id = v_id;
      end if;
    end if;
  else
    if v_code = '' then
      loop
        select coalesce(max(
          case when code ~ ('^' || v_prefix || '[0-9]+$')
               then (regexp_replace(code, '^' || v_prefix, ''))::int else 0 end
        ), 999) + 1 into v_next
        from "Account" where "shopId" = p_shop_id and "isCustomer" = v_is_customer;
        v_code := v_prefix || v_next;
        exit when not exists(select 1 from "Account" where "shopId"=p_shop_id and lower(code)=lower(v_code));
        v_guard := v_guard + 1;
        if v_guard > 100 then return jsonb_build_object('ok', false, 'code', 'code_collision'); end if;
      end loop;
    else
      if exists(select 1 from "Account" x where x."shopId" = p_shop_id and lower(x.code) = lower(v_code)) then
        return jsonb_build_object('ok', false, 'code', 'duplicate_code');
      end if;
    end if;
    v_id := gen_random_uuid()::text;
    insert into "Account" (
      id, "shopId", code, salutation, "firstName", "middleName", "lastName",
      parent, "groupId", "isCustomer", status, website, memo,
      "openingBalance", "retainerAvailable", "creditAvailable",
      "licenseNumber", "gstTinNumber", "cstNumber", "creditDays", "openingDate",
      "stateCode",
      "updatedAt"
    ) values (
      v_id, p_shop_id, v_code, nullif(btrim(p_salutation),''), v_first, nullif(btrim(p_middle_name),''), v_last,
      nullif(btrim(p_parent),''), v_group_id, v_is_customer, p_status, nullif(btrim(p_website),''), nullif(btrim(p_memo),''),
      v_opening, case when v_is_customer then v_opening else 0 end, case when not v_is_customer then v_opening else 0 end,
      nullif(btrim(p_license_number),''), nullif(btrim(p_gst_tin),''), nullif(btrim(p_cst),''), v_credit_days, v_open_date,
      nullif(btrim(p_state_code), ''),
      now()
    );
  end if;

  select ad.id into v_address_id from "Address" ad where ad."shopId"=p_shop_id and ad."entityId"=v_id order by ad."sortOrder", ad.id limit 1;
  if v_address_id is null then
    v_address_id := gen_random_uuid()::text;
    insert into "Address" (id, "shopId", "entityId", "entityType", address1, city, state, zip, "sortOrder", "updatedAt")
    values (v_address_id, p_shop_id, v_id, v_entity_type, nullif(btrim(p_address1),''), nullif(btrim(p_city),''), nullif(btrim(p_state),''), nullif(btrim(p_zip),''), 0, now());
  else
    update "Address" set address1=nullif(btrim(p_address1),''), city=nullif(btrim(p_city),''), state=nullif(btrim(p_state),''), zip=nullif(btrim(p_zip),'') where id=v_address_id;
  end if;

  select cc.id into v_comm_id from "ContactCommunication" cc where cc."shopId"=p_shop_id and cc."addressId"=v_address_id order by cc.id limit 1;
  if v_comm_id is null then
    insert into "ContactCommunication" (id, "shopId", "addressId", phone, mobile, email, "updatedAt")
    values (gen_random_uuid()::text, p_shop_id, v_address_id, nullif(btrim(p_phone),''), nullif(btrim(p_mobile),''), nullif(btrim(p_email),''), now());
  else
    update "ContactCommunication" set phone=nullif(btrim(p_phone),''), mobile=nullif(btrim(p_mobile),''), email=nullif(btrim(p_email),'') where id=v_comm_id;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id, 'code', v_code);
end;
$$;
