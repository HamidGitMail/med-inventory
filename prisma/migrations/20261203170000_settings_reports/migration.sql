-- Settings, users, and basic reports.

create or replace function hb_settings_get(p_shop_id text)
returns table (
  id text, name text, address text, city text, state text, phone text, email text,
  pin text, greeting text, license_number text, gst_tin_number text, cst_number text, website text
)
language sql stable as $$
  select s.id, s.name, s.address, s.city, s.state, s.phone, s.email, s.pin, s.greeting,
         s."licenseNumber", s."gstTinNumber", s."cstNumber", s.website
  from "Shop" s where s.id = p_shop_id;
$$;

create or replace function hb_settings_save(
  p_shop_id text, p_name text, p_address text, p_city text, p_state text, p_phone text,
  p_email text, p_pin text, p_greeting text, p_license_number text, p_gst_tin_number text,
  p_cst_number text, p_website text
) returns jsonb language plpgsql as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
begin
  if v_name = '' then
    return jsonb_build_object('ok', false, 'code', 'name_required');
  end if;
  update "Shop" set
    name = v_name,
    address = nullif(btrim(coalesce(p_address,'')),''),
    city = nullif(btrim(coalesce(p_city,'')),''),
    state = nullif(btrim(coalesce(p_state,'')),''),
    phone = nullif(btrim(coalesce(p_phone,'')),''),
    email = nullif(btrim(coalesce(p_email,'')),''),
    pin = nullif(btrim(coalesce(p_pin,'')),''),
    greeting = nullif(btrim(coalesce(p_greeting,'')),''),
    "licenseNumber" = nullif(btrim(coalesce(p_license_number,'')),''),
    "gstTinNumber" = nullif(btrim(coalesce(p_gst_tin_number,'')),''),
    "cstNumber" = nullif(btrim(coalesce(p_cst_number,'')),''),
    website = nullif(btrim(coalesce(p_website,'')),''),
    "updatedAt" = now()
  where id = p_shop_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;
  return jsonb_build_object('ok', true, 'id', p_shop_id);
end;
$$;

create or replace function hb_users_list(p_shop_id text)
returns table (id text, login_name text, display_name text, role text, is_active boolean, created_at timestamp)
language sql stable as $$
  select u.id, u."loginName", u."displayName", u.role::text, u."isActive", u."createdAt"
  from "User" u where u."shopId" = p_shop_id order by u."createdAt";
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
    where id = v_id and "shopId" = p_shop_id;
    if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function hb_user_delete(p_shop_id text, p_id text)
returns jsonb language plpgsql as $$
declare v_count integer;
begin
  select count(*) into v_count from "User" where "shopId" = p_shop_id;
  if v_count <= 1 then
    return jsonb_build_object('ok', false, 'code', 'in_use');
  end if;
  delete from "User" where id = p_id and "shopId" = p_shop_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Reports
create or replace function hb_report_sales(p_shop_id text)
returns table (
  invoice_count integer, paid_count integer, unpaid_count integer,
  total_amount numeric, total_vat numeric, total_discount numeric, invoice_amount numeric, balance numeric
)
language sql stable as $$
  select
    count(*)::integer,
    count(*) filter (where i.paid)::integer,
    count(*) filter (where not i.paid)::integer,
    coalesce(round(sum(i."totalAmount"),2),0),
    coalesce(round(sum(i."vatAmount"),2),0),
    coalesce(round(sum(i."discountAmount"),2),0),
    coalesce(round(sum(i."invoiceAmount"),2),0),
    coalesce(round(sum(i.balance),2),0)
  from "Invoice" i where i."shopId" = p_shop_id;
$$;

create or replace function hb_report_purchases(p_shop_id text)
returns table (
  bill_count integer, paid_count integer, unpaid_count integer,
  total_amount numeric, total_vat numeric, total_discount numeric, bill_amount numeric, balance numeric
)
language sql stable as $$
  select
    count(*)::integer,
    count(*) filter (where b.paid)::integer,
    count(*) filter (where not b.paid)::integer,
    coalesce(round(sum(b."totalAmount"),2),0),
    coalesce(round(sum(b."vatAmount"),2),0),
    coalesce(round(sum(b."discountAmount"),2),0),
    coalesce(round(sum(b."billAmount"),2),0),
    coalesce(round(sum(b.balance),2),0)
  from "Bill" b where b."shopId" = p_shop_id;
$$;

create or replace function hb_report_payments(p_shop_id text)
returns table (
  customer_count integer, customer_amount numeric, customer_unused numeric,
  distributor_count integer, distributor_amount numeric, distributor_unused numeric
)
language sql stable as $$
  select
    (select count(*)::integer from "Payment" p where p."shopId" = p_shop_id),
    (select coalesce(round(sum(p.amount),2),0) from "Payment" p where p."shopId" = p_shop_id),
    (select coalesce(round(sum(p."retainerAmount"),2),0) from "Payment" p where p."shopId" = p_shop_id),
    (select count(*)::integer from "BillPayment" p where p."shopId" = p_shop_id),
    (select coalesce(round(sum(p.amount),2),0) from "BillPayment" p where p."shopId" = p_shop_id),
    (select coalesce(round(sum(p."creditAmount"),2),0) from "BillPayment" p where p."shopId" = p_shop_id);
$$;

create or replace function hb_report_expenses(p_shop_id text)
returns table (log_count integer, total_amount numeric)
language sql stable as $$
  select count(*)::integer, coalesce(round(sum(l.amount),2),0)
  from "ExpenseLog" l where l."shopId" = p_shop_id;
$$;



-- Extend dashboard
drop function if exists hb_dashboard(text);
create or replace function hb_dashboard(p_shop_id text)
returns table (
  shop_name text, greeting text, item_count integer, group_count integer, account_count integer,
  invoice_count integer, bill_count integer, payment_count integer, expense_total numeric
)
language sql stable as $$
  select
    s.name, s.greeting,
    (select count(*)::integer from "Item" i where i."shopId" = s.id),
    (select count(*)::integer from "Group" g where g."shopId" = s.id),
    (select count(*)::integer from "Account" a where a."shopId" = s.id),
    (select count(*)::integer from "Invoice" v where v."shopId" = s.id),
    (select count(*)::integer from "Bill" b where b."shopId" = s.id),
    (select (count(*)::integer + (select count(*)::integer from "BillPayment" bp where bp."shopId" = s.id)) from "Payment" p where p."shopId" = s.id),
    (select coalesce(round(sum(l.amount),2),0) from "ExpenseLog" l where l."shopId" = s.id)
  from "Shop" s where s.id = p_shop_id;
$$;
