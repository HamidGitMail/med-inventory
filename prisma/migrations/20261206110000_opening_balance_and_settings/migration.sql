-- Opening balance as real account field (no compensating docs) + global settings helpers.

alter table "Account" add column if not exists "openingBalance" numeric(18,2) not null default 0;

-- backfill from legacy compensating docs, then remove them
update "Account" a
set "openingBalance" = coalesce((
  select round(i.balance,2) from "Invoice" i
  where i."shopId"=a."shopId" and i."accountId"=a.id and i."invoiceNumber" < 0
  order by i."updatedAt" desc limit 1
), (
  select round(b.balance,2) from "Bill" b
  where b."shopId"=a."shopId" and b."accountId"=a.id and b."billNumber" = a.id
  order by b."updatedAt" desc limit 1
), a."openingBalance", 0);

delete from "PaymentDetail" pd using "Invoice" i where pd."invoiceId"=i.id and i."invoiceNumber" < 0;
delete from "InvoiceDetail" d using "Invoice" i where d."invoiceId"=i.id and i."invoiceNumber" < 0;
delete from "Invoice" where "invoiceNumber" < 0;

delete from "BillPaymentDetail" bd using "Bill" b where bd."billId"=b.id and b."billNumber" = b."accountId";
delete from "BillDetail" d using "Bill" b where d."billId"=b.id and b."billNumber" = b."accountId";
delete from "Bill" b where b."billNumber" = b."accountId";

create unique index if not exists "GlobalSetting_shop_param_uq" on "GlobalSetting" ("shopId", "paramName");

create or replace function hb_global_settings_list(p_shop_id text)
returns table(param_name text, param_value text, tab_name text)
language sql stable as $$
  select g."paramName", g."paramValue", g."tabName"
  from "GlobalSetting" g
  where g."shopId" = p_shop_id
  order by coalesce(g."tabName",''), g."paramName";
$$;

create or replace function hb_global_setting_save(p_shop_id text, p_name text, p_value text, p_tab text default 'General')
returns jsonb language plpgsql as $$
declare v_name text := btrim(coalesce(p_name,''));
begin
  if v_name = '' then return jsonb_build_object('ok', false, 'code', 'name_required'); end if;
  insert into "GlobalSetting"(id, "shopId", "paramName", "paramValue", "tabName", "updatedAt")
  values (gen_random_uuid()::text, p_shop_id, v_name, coalesce(p_value,''), coalesce(nullif(btrim(p_tab),''),'General'), now())
  on conflict ("shopId", "paramName")
  do update set "paramValue" = excluded."paramValue", "tabName" = excluded."tabName", "updatedAt" = now();
  return jsonb_build_object('ok', true);
end;
$$;
drop function if exists hb_account_save(text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,text,text,text,text,numeric);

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
  v_entity_type := case when v_is_customer then 1 else 2 end;
  v_domain := v_type::"EntityDomain";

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
create or replace function hb_account_recalc_balance(p_shop_id text, p_account_id text)
returns void language plpgsql as $$
declare v_opening numeric := 0; v_is_customer boolean := true;
begin
  select coalesce(a."openingBalance",0), a."isCustomer" into v_opening, v_is_customer
  from "Account" a where a.id=p_account_id and a."shopId"=p_shop_id;
  if not found then return; end if;
  if v_is_customer then
    update "Account" a set balance = round(v_opening + coalesce((select sum(i.balance) from "Invoice" i where i."shopId"=p_shop_id and i."accountId"=p_account_id),0),2), "updatedAt"=now()
    where a.id=p_account_id and a."shopId"=p_shop_id;
  else
    update "Account" a set balance = round(v_opening + coalesce((select sum(b.balance) from "Bill" b where b."shopId"=p_shop_id and b."accountId"=p_account_id),0),2), "updatedAt"=now()
    where a.id=p_account_id and a."shopId"=p_shop_id;
  end if;
end;
$$;

drop function if exists hb_account_get(text,text);
create or replace function hb_account_get(p_shop_id text, p_id text)
returns table(
  id text, code text, salutation text, first_name text, middle_name text, last_name text,
  parent text, group_id text, group_name text, is_customer boolean, status integer,
  website text, memo text, updated_at timestamp, phone text, mobile text, email text,
  opening_balance numeric, address1 text, city text, state text, zip text
) language sql stable as $$
  select
    a.id, a.code, a.salutation, a."firstName", a."middleName", a."lastName",
    a.parent, a."groupId", g.name, a."isCustomer", a.status, a.website, a.memo,
    a."updatedAt", c.phone, c.mobile, c.email,
    a."openingBalance",
    ad.address1, ad.city, ad.state, ad.zip
  from "Account" a
  left join "Group" g on g.id = a."groupId"
  left join lateral (select ad.* from "Address" ad where ad."shopId"=a."shopId" and ad."entityId"=a.id order by ad."sortOrder" asc, ad.id asc limit 1) ad on true
  left join lateral (select cc.* from "ContactCommunication" cc where cc."shopId"=a."shopId" and cc."addressId"=ad.id order by cc.id asc limit 1) c on true
  where a."shopId" = p_shop_id and a.id = p_id;
$$;

drop function if exists hb_account_balances(text,text);
create or replace function hb_account_balances(p_shop_id text, p_account_id text)
returns table(account_id text, is_customer boolean, balance numeric, opening_balance numeric, retainer_available numeric, credit_available numeric)
language sql stable as $$
  select a.id, a."isCustomer", a.balance, a."openingBalance", a."retainerAvailable", a."creditAvailable"
  from "Account" a where a.id = p_account_id and a."shopId" = p_shop_id;
$$;

drop function if exists hb_account_statement(text,text);
create or replace function hb_account_statement(p_shop_id text, p_account_id text)
returns table(
  entry_kind text, entry_id text, entry_date timestamp, reference text,
  amount numeric, doc_balance numeric, paid boolean, pay_method integer, unused numeric
) language sql stable as $$
  select * from (
    select 'opening'::text as entry_kind, a.id as entry_id, a."createdAt" as entry_date, 'Opening balance'::text as reference,
           a."openingBalance" as amount, null::numeric as doc_balance, null::boolean as paid, null::integer as pay_method, null::numeric as unused
    from "Account" a where a.id = p_account_id and a."shopId" = p_shop_id and coalesce(a."openingBalance",0) <> 0

    union all
    select 'document'::text, i.id, i."invoiceDate", i."invoiceNumber"::text,
           i."invoiceAmount", i.balance, i.paid, null::integer, null::numeric
    from "Invoice" i
    join "Account" a on a.id = i."accountId" and a."shopId" = i."shopId"
    where i."shopId" = p_shop_id and a.id = p_account_id and a."isCustomer" and i."invoiceNumber" > 0

    union all
    select 'document'::text, b.id, b."billDate", b."billNumber",
           b."billAmount", b.balance, b.paid, null::integer, null::numeric
    from "Bill" b
    join "Account" a on a.id = b."accountId" and a."shopId" = b."shopId"
    where b."shopId" = p_shop_id and a.id = p_account_id and not a."isCustomer" and b."billNumber" <> b."accountId"

    union all
    select 'payment'::text, p.id, p."paymentDate", coalesce(p."receiptNo", p.id),
           p.amount, null::numeric, null::boolean, p."payMethod", p."retainerAmount"
    from "Payment" p join "Account" a on a.id = p."payeeId" and a."shopId" = p."shopId"
    where p."shopId" = p_shop_id and a.id = p_account_id and a."isCustomer"

    union all
    select 'payment'::text, p.id, p."paymentDate", coalesce(p."receiptNo", p.id),
           p.amount, null::numeric, null::boolean, p."payMethod", p."creditAmount"
    from "BillPayment" p join "Account" a on a.id = p."payeeId" and a."shopId" = p."shopId"
    where p."shopId" = p_shop_id and a.id = p_account_id and not a."isCustomer"
  ) s
  order by s.entry_date desc, s.entry_kind desc;
$$;