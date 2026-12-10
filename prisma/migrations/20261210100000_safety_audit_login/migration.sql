-- Login throttling, live user status, self-service password change, an audit trail,
-- and an account delete that refuses while receipts, credit notes or retainer/credit remain.

alter table "User" add column if not exists "failedLogins" integer not null default 0;
alter table "User" add column if not exists "lockedUntil" timestamp(3);

create table if not exists "AuditLog" (
  id          text primary key default gen_random_uuid()::text,
  "shopId"    text not null references "Shop"(id) on delete cascade,
  "userId"    text,
  "userName"  text,
  action      text not null,
  entity      text,
  "entityId"  text,
  summary     text,
  "createdAt" timestamp(3) not null default now()
);
create index if not exists "AuditLog_shopId_createdAt_idx" on "AuditLog" ("shopId", "createdAt");

create or replace function hb_audit_add(
  p_shop_id text, p_user_id text, p_user_name text, p_action text,
  p_entity text, p_entity_id text, p_summary text
)
returns jsonb
language sql
as $$
  insert into "AuditLog" ("shopId", "userId", "userName", action, entity, "entityId", summary, "createdAt")
  values (p_shop_id, p_user_id, p_user_name, p_action, p_entity, p_entity_id, p_summary, now())
  returning jsonb_build_object('ok', true);
$$;

create or replace function hb_audit_list(p_shop_id text, p_limit integer default 200)
returns table (id text, created_at timestamp, user_name text, action text, entity text, entity_id text, summary text)
language sql
stable
as $$
  select a.id, a."createdAt", a."userName", a.action, a.entity, a."entityId", a.summary
  from "AuditLog" a
  where a."shopId" = p_shop_id
  order by a."createdAt" desc
  limit p_limit;
$$;

create or replace function hb_login_throttle(p_login text)
returns table (locked_until timestamp, failed_logins integer)
language sql
stable
as $$
  select u."lockedUntil", u."failedLogins"
  from "User" u
  where u."loginName" = p_login
  limit 1;
$$;

create or replace function hb_login_failed(p_login text)
returns jsonb
language plpgsql
as $$
declare
  v_user_id text;
  v_shop_id text;
  v_count   integer;
  v_locked  timestamp;
begin
  update "User" u
  set "failedLogins" = u."failedLogins" + 1
  where u."loginName" = p_login
  returning u.id, u."shopId", u."failedLogins" into v_user_id, v_shop_id, v_count;

  if v_user_id is null then
    return jsonb_build_object('locked', false, 'attemptsLeft', 0);
  end if;

  if v_count >= 5 then
    v_locked := now() + interval '15 minutes';
    update "User" set "lockedUntil" = v_locked, "failedLogins" = 0 where id = v_user_id;
    perform hb_audit_add(v_shop_id, null, p_login, 'login_locked', 'User', v_user_id, 'Locked after repeated failed sign-ins');
    return jsonb_build_object('locked', true, 'lockedUntil', v_locked);
  end if;

  perform hb_audit_add(v_shop_id, null, p_login, 'login_failed', 'User', v_user_id, 'Failed sign-in');
  return jsonb_build_object('locked', false, 'attemptsLeft', 5 - v_count);
end;
$$;

create or replace function hb_login_succeeded(p_user_id text)
returns jsonb
language plpgsql
as $$
begin
  update "User" set "failedLogins" = 0, "lockedUntil" = null where id = p_user_id;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function hb_user_status(p_shop_id text, p_user_id text)
returns table (role "UserRole", is_active boolean, login_name text, display_name text)
language sql
stable
as $$
  select u.role, u."isActive", u."loginName", u."displayName"
  from "User" u
  where u."shopId" = p_shop_id and u.id = p_user_id
  limit 1;
$$;

create or replace function hb_user_password_set(p_shop_id text, p_user_id text, p_hash text)
returns jsonb
language plpgsql
as $$
begin
  update "User" set "passwordHash" = p_hash, "updatedAt" = now()
  where "shopId" = p_shop_id and id = p_user_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;
  return jsonb_build_object('ok', true, 'id', p_user_id);
end;
$$;

create or replace function hb_account_delete(p_shop_id text, p_id text)
returns jsonb
language plpgsql
as $$
declare
  v_code     text;
  v_retainer numeric := 0;
  v_credit   numeric := 0;
  v_invoices integer := 0;
  v_bills    integer := 0;
  v_receipts integer := 0;
  v_notes    integer := 0;
begin
  select a.code, coalesce(a."retainerAvailable", 0), coalesce(a."creditAvailable", 0)
    into v_code, v_retainer, v_credit
  from "Account" a
  where a.id = p_id and a."shopId" = p_shop_id;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  select count(*)::integer into v_invoices from "Invoice" v where v."shopId" = p_shop_id and v."accountId" = p_id;
  select count(*)::integer into v_bills from "Bill" b where b."shopId" = p_shop_id and b."accountId" = p_id;
  select (
    (select count(*) from "Payment" p where p."shopId" = p_shop_id and p."payeeId" = p_id)
    + (select count(*) from "BillPayment" p where p."shopId" = p_shop_id and p."payeeId" = p_id)
  )::integer into v_receipts;
  select (
    (select count(*) from "CustomerCreditNote" n where n."shopId" = p_shop_id and n."accountId" = p_id)
    + (select count(*) from "DistributorCreditNote" n where n."shopId" = p_shop_id and n."accountId" = p_id)
  )::integer into v_notes;

  if v_invoices + v_bills + v_receipts + v_notes > 0 then
    return jsonb_build_object(
      'ok', false, 'code', 'in_use', 'account_code', v_code,
      'invoices', v_invoices, 'bills', v_bills, 'receipts', v_receipts, 'credit_notes', v_notes
    );
  end if;

  if v_retainer > 0.005 or v_credit > 0.005 then
    return jsonb_build_object(
      'ok', false, 'code', 'balance_held', 'account_code', v_code,
      'retainer', v_retainer, 'credit', v_credit
    );
  end if;

  delete from "ContactCommunication" cc
  using "Address" ad
  where cc."addressId" = ad.id and ad."shopId" = p_shop_id and ad."entityId" = p_id;
  delete from "Address" where "shopId" = p_shop_id and "entityId" = p_id;
  delete from "Account" where id = p_id and "shopId" = p_shop_id;

  return jsonb_build_object('ok', true);
end;
$$;
