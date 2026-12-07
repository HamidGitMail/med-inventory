-- Opening balance is an advance, not an unpaid document:
--   * customer opening -> Account.retainerAvailable
--   * distributor opening -> Account.creditAvailable
-- It no longer contributes to Account.balance, so it cannot be counted twice.
-- Existing openings that were counted in the open balance are moved over once,
-- and every balance is recomputed from documents only.

create or replace function hb_account_recalc_balance(p_shop_id text, p_account_id text)
returns void language plpgsql as $$
declare v_is_customer boolean := true;
begin
  select a."isCustomer" into v_is_customer
  from "Account" a where a.id=p_account_id and a."shopId"=p_shop_id;
  if not found then return; end if;
  if v_is_customer then
    update "Account" a set balance = round(coalesce((select sum(i.balance) from "Invoice" i where i."shopId"=p_shop_id and i."accountId"=p_account_id),0),2), "updatedAt"=now()
    where a.id=p_account_id and a."shopId"=p_shop_id;
  else
    update "Account" a set balance = round(coalesce((select sum(b.balance) from "Bill" b where b."shopId"=p_shop_id and b."accountId"=p_account_id and b."billNumber" <> b."accountId"),0),2), "updatedAt"=now()
    where a.id=p_account_id and a."shopId"=p_shop_id;
  end if;
end;
$$;

-- Move existing openings out of the open balance and into the advance bucket.
update "Account" a
set "retainerAvailable" = case when a."isCustomer" then greatest(round(a."retainerAvailable" + a."openingBalance", 2), 0) else a."retainerAvailable" end,
    "creditAvailable"   = case when a."isCustomer" then a."creditAvailable" else greatest(round(a."creditAvailable" + a."openingBalance", 2), 0) end,
    "updatedAt" = now()
where coalesce(a."openingBalance", 0) <> 0;

-- Re-derive open balances from documents only.
update "Account" a
set balance = round(case
  when a."isCustomer" then coalesce((select sum(i.balance) from "Invoice" i where i."shopId"=a."shopId" and i."accountId"=a.id), 0)
  else coalesce((select sum(b.balance) from "Bill" b where b."shopId"=a."shopId" and b."accountId"=a.id and b."billNumber" <> b."accountId"), 0)
end, 2);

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
    select coalesce(a."openingBalance", 0), a."isCustomer"
      into v_old_opening, v_old_is_customer
    from "Account" a where a.id = v_id and a."shopId" = p_shop_id;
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

create or replace function hb_retainers_list(
  p_shop_id text, p_search text default '', p_from date default null, p_to date default null
)
returns table(
  id text, entry_date timestamp, account_id text, account_code text, account_name text,
  kind text, amount numeric, applied numeric, balance_effect numeric, method integer,
  memo text, reference text
) language sql stable as $$
  select s.* from (
    select
      p.id as id,
      p."paymentDate" as entry_date,
      a.id as account_id,
      a."code" as account_code,
      coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code") as account_name,
      case
        when p."payMethod" = 2 then 'APPLY'
        when p."payMethod" = 3 then 'REFUND'
        else 'RECEIVE'
      end as kind,
      round(p.amount, 2) as amount,
      round(coalesce((select sum(d."amountPaid") from "PaymentDetail" d where d."paymentId" = p.id), 0), 2) as applied,
      round(
        coalesce(p."retainerAmount", 0)
        - case when p."payMethod" in (2, 3) then p.amount else 0 end
      , 2) as balance_effect,
      p."payMethod" as method,
      p.memo as memo,
      coalesce(p."receiptNo", '') as reference
    from "Payment" p
    join "Account" a on a.id = p."payeeId" and a."shopId" = p."shopId"
    where p."shopId" = p_shop_id
      and (
        coalesce(p."retainerAmount", 0) > 0
        or p."payMethod" in (2, 3)
      )
      and (p_from is null or p."paymentDate"::date >= p_from)
      and (p_to is null or p."paymentDate"::date <= p_to)
      and (
        coalesce(p_search, '') = ''
        or coalesce(p."receiptNo", '') ilike '%' || p_search || '%'
        or coalesce(p.memo, '') ilike '%' || p_search || '%'
        or a."code" ilike '%' || p_search || '%'
        or coalesce(a."firstName", '') ilike '%' || p_search || '%'
        or coalesce(a."lastName", '') ilike '%' || p_search || '%'
        or coalesce(a."parent", '') ilike '%' || p_search || '%'
      )

    union all

    select
      'opening:' || a.id,
      a."createdAt",
      a.id,
      a."code",
      coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
      'OPENING'::text,
      round(a."openingBalance", 2),
      0::numeric,
      round(a."openingBalance", 2),
      null::integer,
      'Opening balance'::text,
      'Opening balance'::text
    from "Account" a
    where a."shopId" = p_shop_id
      and a."isCustomer"
      and coalesce(a."openingBalance", 0) > 0
      and (p_from is null or a."createdAt"::date >= p_from)
      and (p_to is null or a."createdAt"::date <= p_to)
      and (
        coalesce(p_search, '') = ''
        or 'Opening balance' ilike '%' || p_search || '%'
        or a."code" ilike '%' || p_search || '%'
        or coalesce(a."firstName", '') ilike '%' || p_search || '%'
        or coalesce(a."lastName", '') ilike '%' || p_search || '%'
        or coalesce(a."parent", '') ilike '%' || p_search || '%'
      )
  ) s
  order by s.entry_date desc, s.id desc;
$$;

create or replace function hb_credits_list(
  p_shop_id text, p_search text default '', p_from date default null, p_to date default null
)
returns table(
  id text, entry_date timestamp, account_id text, account_code text, account_name text,
  kind text, amount numeric, applied numeric, balance_effect numeric, method integer,
  memo text, reference text
) language sql stable as $$
  select s.* from (
    select
      p.id as id,
      p."paymentDate" as entry_date,
      a.id as account_id,
      a."code" as account_code,
      coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code") as account_name,
      case
        when p."payMethod" = 2 then 'APPLY'
        when p."payMethod" = 3 then 'REFUND'
        else 'RECEIVE'
      end as kind,
      round(p.amount, 2) as amount,
      round(coalesce((select sum(d."amountPaid") from "BillPaymentDetail" d where d."billPaymentId" = p.id), 0), 2) as applied,
      round(
        coalesce(p."creditAmount", 0)
        - case when p."payMethod" in (2, 3) then p.amount else 0 end
      , 2) as balance_effect,
      p."payMethod" as method,
      p.memo as memo,
      coalesce(p."receiptNo", '') as reference
    from "BillPayment" p
    join "Account" a on a.id = p."payeeId" and a."shopId" = p."shopId"
    where p."shopId" = p_shop_id
      and (
        coalesce(p."creditAmount", 0) > 0
        or p."payMethod" in (2, 3)
      )
      and (p_from is null or p."paymentDate"::date >= p_from)
      and (p_to is null or p."paymentDate"::date <= p_to)
      and (
        coalesce(p_search, '') = ''
        or coalesce(p."receiptNo", '') ilike '%' || p_search || '%'
        or coalesce(p.memo, '') ilike '%' || p_search || '%'
        or a."code" ilike '%' || p_search || '%'
        or coalesce(a."firstName", '') ilike '%' || p_search || '%'
        or coalesce(a."lastName", '') ilike '%' || p_search || '%'
        or coalesce(a."parent", '') ilike '%' || p_search || '%'
      )

    union all

    select
      'opening:' || a.id,
      a."createdAt",
      a.id,
      a."code",
      coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
      'OPENING'::text,
      round(a."openingBalance", 2),
      0::numeric,
      round(a."openingBalance", 2),
      null::integer,
      'Opening balance'::text,
      'Opening balance'::text
    from "Account" a
    where a."shopId" = p_shop_id
      and not a."isCustomer"
      and coalesce(a."openingBalance", 0) > 0
      and (p_from is null or a."createdAt"::date >= p_from)
      and (p_to is null or a."createdAt"::date <= p_to)
      and (
        coalesce(p_search, '') = ''
        or 'Opening balance' ilike '%' || p_search || '%'
        or a."code" ilike '%' || p_search || '%'
        or coalesce(a."firstName", '') ilike '%' || p_search || '%'
        or coalesce(a."lastName", '') ilike '%' || p_search || '%'
        or coalesce(a."parent", '') ilike '%' || p_search || '%'
      )
  ) s
  order by s.entry_date desc, s.id desc;
$$;

create or replace function hb_account_statement(p_shop_id text, p_account_id text)
returns table(
  entry_kind text, entry_id text, entry_date timestamp, reference text,
  amount numeric, doc_balance numeric, paid boolean, pay_method integer, unused numeric
) language sql stable as $$
  select * from (
    select 'opening'::text as entry_kind, a.id as entry_id, a."createdAt" as entry_date,
           case when a."isCustomer" then 'Opening retainer' else 'Opening credit' end as reference,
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
