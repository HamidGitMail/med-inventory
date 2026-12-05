-- Extra contact details from the legacy Communication record: home, work, fax,
-- Skype and Facebook. They live on the account's first ContactCommunication row,
-- next to phone, mobile, email and web that hb_account_save maintains.

create or replace function hb_account_contacts_get(p_shop_id text, p_account_id text)
returns table(home text, work_contact text, fax text, skype text, facebook text)
language sql stable as $$
  select cc.home, cc."workContact", cc.fax, cc.skype, cc.facebook
  from "Address" ad
  join "ContactCommunication" cc on cc."addressId" = ad.id and cc."shopId" = ad."shopId"
  where ad."shopId" = p_shop_id and ad."entityId" = p_account_id
  order by ad."sortOrder" asc, ad.id asc, cc.id asc
  limit 1;
$$;

create or replace function hb_account_contacts_save(
  p_shop_id text, p_account_id text, p_home text, p_work text, p_fax text, p_skype text, p_facebook text
) returns jsonb language plpgsql as $$
declare
  v_address_id text;
  v_comm_id text;
begin
  if not exists (select 1 from "Account" a where a.id = p_account_id and a."shopId" = p_shop_id) then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  select ad.id into v_address_id from "Address" ad
  where ad."shopId" = p_shop_id and ad."entityId" = p_account_id
  order by ad."sortOrder" asc, ad.id asc limit 1;
  if v_address_id is null then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  select cc.id into v_comm_id from "ContactCommunication" cc
  where cc."shopId" = p_shop_id and cc."addressId" = v_address_id
  order by cc.id asc limit 1;

  if v_comm_id is null then
    insert into "ContactCommunication"
      (id, "shopId", "addressId", home, "workContact", fax, skype, facebook, "updatedAt")
    values
      (gen_random_uuid()::text, p_shop_id, v_address_id,
       nullif(btrim(coalesce(p_home, '')), ''), nullif(btrim(coalesce(p_work, '')), ''),
       nullif(btrim(coalesce(p_fax, '')), ''), nullif(btrim(coalesce(p_skype, '')), ''),
       nullif(btrim(coalesce(p_facebook, '')), ''), now());
  else
    update "ContactCommunication" set
      home = nullif(btrim(coalesce(p_home, '')), ''),
      "workContact" = nullif(btrim(coalesce(p_work, '')), ''),
      fax = nullif(btrim(coalesce(p_fax, '')), ''),
      skype = nullif(btrim(coalesce(p_skype, '')), ''),
      facebook = nullif(btrim(coalesce(p_facebook, '')), ''),
      "updatedAt" = now()
    where id = v_comm_id;
  end if;

  return jsonb_build_object('ok', true);
end;
$$;
