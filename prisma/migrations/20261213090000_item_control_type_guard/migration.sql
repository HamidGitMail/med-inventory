-- Item control hygiene: allowed-item lists live in CustomerItemControl for
-- customers and DistributorItemControl for distributors. When an account was
-- switched between customer and distributor, stale rows in the other table
-- kept constraining the account because both list functions unioned the two
-- tables. Only read the table that matches the account's current type, and
-- clear the other table when saving a new list.

create or replace function hb_account_item_restrictions(p_shop_id text)
returns table(account_id text, item_name text) language sql stable as $$
  select c."accountId", c."itemName"
  from "CustomerItemControl" c
  join "Account" a on a.id = c."accountId" and a."shopId" = c."shopId"
  where c."shopId" = p_shop_id and c."itemName" is not null and a."isCustomer"
  union all
  select d."accountId", d."itemName"
  from "DistributorItemControl" d
  join "Account" a on a.id = d."accountId" and a."shopId" = d."shopId"
  where d."shopId" = p_shop_id and d."itemName" is not null and not a."isCustomer";
$$;

create or replace function hb_account_items_list(p_shop_id text, p_account_id text)
returns table(item_name text) language sql stable as $$
  select c."itemName"
  from "CustomerItemControl" c
  join "Account" a on a.id = c."accountId" and a."shopId" = c."shopId"
  where c."shopId" = p_shop_id and c."accountId" = p_account_id
    and c."itemName" is not null and a."isCustomer"
  union
  select d."itemName"
  from "DistributorItemControl" d
  join "Account" a on a.id = d."accountId" and a."shopId" = d."shopId"
  where d."shopId" = p_shop_id and d."accountId" = p_account_id
    and d."itemName" is not null and not a."isCustomer"
  order by 1;
$$;

create or replace function hb_account_items_save(p_shop_id text, p_account_id text, p_items jsonb)
returns jsonb language plpgsql as $$
declare
  v_is_customer boolean;
  v_name text;
begin
  select a."isCustomer" into v_is_customer from "Account" a
  where a.id = p_account_id and a."shopId" = p_shop_id;
  if v_is_customer is null then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    return jsonb_build_object('ok', false, 'code', 'bad_type');
  end if;

  delete from "CustomerItemControl" where "accountId" = p_account_id and "shopId" = p_shop_id;
  delete from "DistributorItemControl" where "accountId" = p_account_id and "shopId" = p_shop_id;

  for v_name in
    select distinct btrim(t.v) from jsonb_array_elements_text(p_items) as t(v)
    where btrim(t.v) <> ''
  loop
    if exists (select 1 from "Item" i where i."shopId" = p_shop_id and i.name = v_name) then
      if v_is_customer then
        insert into "CustomerItemControl" (id, "shopId", "accountId", "itemName", "createdAt")
        values (gen_random_uuid()::text, p_shop_id, p_account_id, v_name, now());
      else
        insert into "DistributorItemControl" (id, "shopId", "accountId", "itemName", "createdAt")
        values (gen_random_uuid()::text, p_shop_id, p_account_id, v_name, now());
      end if;
    end if;
  end loop;

  return jsonb_build_object('ok', true);
end;
$$;
