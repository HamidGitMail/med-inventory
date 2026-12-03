-- The app shell only needs the shop name, not the dashboard counters.
create or replace function hb_shop_get(p_shop_id text)
returns table (
  id       text,
  name     text,
  greeting text
)
language sql
stable
as $$
  select s.id, s.name, s.greeting
  from "Shop" s
  where s.id = p_shop_id
  limit 1;
$$;
