-- Accounts list and exports carry the primary address (address line, city, state, PIN/ZIP).

drop function if exists hb_accounts_list(text, text, text);
create or replace function hb_accounts_list(p_shop_id text, p_kind text default 'all', p_search text default '')
returns table(
  id text, code text, salutation text, first_name text, middle_name text, last_name text,
  parent text, group_id text, group_name text, is_customer boolean, status integer,
  website text, memo text, updated_at timestamp, phone text, mobile text, email text,
  opening_balance numeric, retainer_available numeric, credit_available numeric, balance numeric,
  address1 text, city text, state text, zip text
)
language sql stable as $$
  select
    a.id, a.code, a.salutation, a."firstName", a."middleName", a."lastName",
    a.parent, a."groupId", g.name, a."isCustomer", a.status, a.website, a.memo,
    a."updatedAt", c.phone, c.mobile, c.email,
    a."openingBalance", a."retainerAvailable", a."creditAvailable", a.balance,
    ad.address1, ad.city, ad.state, ad.zip
  from "Account" a
  left join "Group" g on g.id = a."groupId"
  left join lateral (
    select ad.id, ad.address1, ad.city, ad.state, ad.zip from "Address" ad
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
