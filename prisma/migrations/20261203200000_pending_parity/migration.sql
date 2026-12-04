-- Pending parity: opening balances, invoice stock decrement, account opening balance exposure.

drop function if exists public.hb_account_get(text,text);
create or replace function hb_account_get(p_shop_id text, p_id text)
returns table(
  id text, code text, salutation text, first_name text, middle_name text, last_name text,
  parent text, group_id text, group_name text, is_customer boolean, status integer,
  website text, memo text, updated_at timestamp, phone text, mobile text, email text,
  opening_balance numeric, address1 text, city text, state text, zip text
)
language sql stable as $$
  select
    a.id, a.code, a.salutation, a."firstName", a."middleName", a."lastName",
    a.parent, a."groupId", g.name, a."isCustomer", a.status, a.website, a.memo,
    a."updatedAt", c.phone, c.mobile, c.email,
    coalesce((
      select case when a."isCustomer"
        then (select i.balance from "Invoice" i where i."shopId"=p_shop_id and i."accountId"=a.id and i."invoiceNumber" < 0 order by i."updatedAt" desc limit 1)
        else (select b.balance from "Bill" b where b."shopId"=p_shop_id and b."accountId"=a.id and b."billNumber" = a.id order by b."updatedAt" desc limit 1)
      end
    ), 0) as opening_balance,
    ad.address1, ad.city, ad.state, ad.zip
  from "Account" a
  left join "Group" g on g.id = a."groupId"
  left join lateral (
    select ad.id, ad.address1, ad.city, ad.state, ad.zip
    from "Address" ad
    where ad."shopId" = a."shopId" and ad."entityId" = a.id
    order by ad."sortOrder" asc, ad.id asc limit 1
  ) ad on true
  left join lateral (
    select cc.phone, cc.mobile, cc.email
    from "ContactCommunication" cc
    where cc."shopId" = a."shopId" and cc."addressId" = ad.id
    order by cc.id asc limit 1
  ) c on true
  where a."shopId" = p_shop_id and a.id = p_id
  limit 1;
$$;

drop function if exists public.hb_accounts_list(text,text,text);
create or replace function hb_accounts_list(p_shop_id text, p_kind text default 'all', p_search text default '')
returns table(
  id text, code text, salutation text, first_name text, middle_name text, last_name text,
  parent text, group_id text, group_name text, is_customer boolean, status integer,
  website text, memo text, updated_at timestamp, phone text, mobile text, email text,
  opening_balance numeric
)
language sql stable as $$
  select
    a.id, a.code, a.salutation, a."firstName", a."middleName", a."lastName",
    a.parent, a."groupId", g.name, a."isCustomer", a.status, a.website, a.memo,
    a."updatedAt", c.phone, c.mobile, c.email,
    coalesce((
      select case when a."isCustomer"
        then (select i.balance from "Invoice" i where i."shopId"=p_shop_id and i."accountId"=a.id and i."invoiceNumber" < 0 order by i."updatedAt" desc limit 1)
        else (select b.balance from "Bill" b where b."shopId"=p_shop_id and b."accountId"=a.id and b."billNumber" = a.id order by b."updatedAt" desc limit 1)
      end
    ), 0) as opening_balance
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

-- Replace account save with opening-balance handling (legacy PrevBalance behavior).
drop function if exists public.hb_account_save(text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,text,text,text,text);
create or replace function hb_account_save(
  p_shop_id text, p_id text, p_type text, p_code text, p_salutation text,
  p_first_name text, p_middle_name text, p_last_name text, p_parent text,
  p_group_id text, p_status integer, p_phone text, p_mobile text, p_email text,
  p_website text, p_address1 text, p_city text, p_state text, p_zip text, p_memo text,
  p_opening_balance numeric default 0
)
returns jsonb
language plpgsql
as $$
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
  v_prev_inv_id text;
  v_prev_inv_num integer;
  v_prev_inv_amt numeric := 0;
  v_prev_inv_bal numeric := 0;
  v_prev_bill_id text;
  v_prev_bill_amt numeric := 0;
  v_prev_bill_bal numeric := 0;
begin
  if v_type not in ('CUSTOMER', 'DISTRIBUTOR') then
    return jsonb_build_object('ok', false, 'code', 'bad_type');
  end if;
  if v_first = '' or v_last = '' then
    return jsonb_build_object('ok', false, 'code', 'name_required');
  end if;

  v_is_customer := v_type = 'CUSTOMER';
  v_entity_type := case when v_is_customer then 1 else 2 end;
  v_domain := v_type::"EntityDomain";

  select g.id into v_group_id
  from "Group" g
  where g.id = nullif(btrim(coalesce(p_group_id, '')), '')
    and g."shopId" = p_shop_id and g.domain = v_domain;
  if v_group_id is null then
    select g.id into v_group_id from "Group" g
    where g."shopId" = p_shop_id and g.domain = v_domain
      and g.name = case when v_is_customer then 'ALL CUSTOMERS' else 'ALL DISTRIBUTORS' end
    limit 1;
  end if;

  if v_code = '' then
    v_prefix := case when v_is_customer then 'C' else 'D' end;
    select count(*)::integer + 1 into v_next
    from "Account" a where a."shopId" = p_shop_id and a."isCustomer" = v_is_customer;
    loop
      v_code := v_prefix || '-' || lpad(v_next::text, 4, '0');
      exit when not exists (select 1 from "Account" a where a."shopId" = p_shop_id and a.code = v_code);
      v_next := v_next + 1; v_guard := v_guard + 1;
      if v_guard > 5000 then return jsonb_build_object('ok', false, 'code', 'code_exhausted'); end if;
    end loop;
  end if;

  if v_id is null then
    insert into "Account"
      (id, "shopId", code, salutation, "firstName", "middleName", "lastName", parent, "groupId", "isCustomer", status, website, memo, "updatedAt")
    values
      (gen_random_uuid()::text, p_shop_id, v_code,
       nullif(btrim(coalesce(p_salutation, '')), ''), v_first,
       nullif(btrim(coalesce(p_middle_name, '')), ''), v_last,
       nullif(btrim(coalesce(p_parent, '')), ''), v_group_id, v_is_customer, coalesce(p_status, 1),
       nullif(btrim(coalesce(p_website, '')), ''), nullif(btrim(coalesce(p_memo, '')), ''), now())
    returning id into v_id;
  else
    update "Account" set
      code = v_code,
      salutation = nullif(btrim(coalesce(p_salutation, '')), ''),
      "firstName" = v_first,
      "middleName" = nullif(btrim(coalesce(p_middle_name, '')), ''),
      "lastName" = v_last,
      parent = nullif(btrim(coalesce(p_parent, '')), ''),
      "groupId" = v_group_id,
      "isCustomer" = v_is_customer,
      status = coalesce(p_status, 1),
      website = nullif(btrim(coalesce(p_website, '')), ''),
      memo = nullif(btrim(coalesce(p_memo, '')), ''),
      "updatedAt" = now()
    where id = v_id and "shopId" = p_shop_id;
    if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  end if;

  select ad.id into v_address_id from "Address" ad
  where ad."shopId" = p_shop_id and ad."entityId" = v_id
  order by ad."sortOrder" asc, ad.id asc limit 1;
  if v_address_id is null then
    insert into "Address"(id,"shopId","entityId","entityType",address1,city,state,zip,"updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_id,v_entity_type,
      nullif(btrim(coalesce(p_address1,'')),''),nullif(btrim(coalesce(p_city,'')),''),nullif(btrim(coalesce(p_state,'')),''),nullif(btrim(coalesce(p_zip,'')),''),now())
    returning id into v_address_id;
  else
    update "Address" set "entityType"=v_entity_type,address1=nullif(btrim(coalesce(p_address1,'')),''),city=nullif(btrim(coalesce(p_city,'')),''),state=nullif(btrim(coalesce(p_state,'')),''),zip=nullif(btrim(coalesce(p_zip,'')),''),"updatedAt"=now()
    where id=v_address_id;
  end if;

  select cc.id into v_comm_id from "ContactCommunication" cc
  where cc."shopId" = p_shop_id and cc."addressId" = v_address_id order by cc.id asc limit 1;
  if v_comm_id is null then
    insert into "ContactCommunication"(id,"shopId","addressId",phone,mobile,email,web,"updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_address_id,nullif(btrim(coalesce(p_phone,'')),''),nullif(btrim(coalesce(p_mobile,'')),''),nullif(btrim(coalesce(p_email,'')),''),nullif(btrim(coalesce(p_website,'')),''),now());
  else
    update "ContactCommunication" set phone=nullif(btrim(coalesce(p_phone,'')),''),mobile=nullif(btrim(coalesce(p_mobile,'')),''),email=nullif(btrim(coalesce(p_email,'')),''),web=nullif(btrim(coalesce(p_website,'')),''),"updatedAt"=now() where id=v_comm_id;
  end if;

  -- Opening balance parity: legacy created compensating invoice (customer, negative number) or bill (distributor, billNumber=accountId).
  if v_is_customer then
    select i.id, i."invoiceAmount", i.balance into v_prev_inv_id, v_prev_inv_amt, v_prev_inv_bal
    from "Invoice" i where i."shopId"=p_shop_id and i."accountId"=v_id and i."invoiceNumber" < 0
    order by i."updatedAt" desc limit 1 for update;
    if v_opening > 0 then
      if v_prev_inv_id is not null and v_prev_inv_amt = v_prev_inv_bal then
        update "Invoice" set balance=v_opening, "invoiceAmount"=v_opening, "totalAmount"=v_opening, "invoiceType"=1, paid=false, "updatedAt"=now() where id=v_prev_inv_id;
      elsif v_prev_inv_id is null then
        select coalesce(min(i."invoiceNumber"),0)-1 into v_prev_inv_num from "Invoice" i where i."shopId"=p_shop_id;
        insert into "Invoice"(id,"shopId","invoiceNumber","accountId","invoiceType","invoiceDate","memo","totalAmount","vatAmount","discountAmount","invoiceAmount","balance","paid","updatedAt")
        values (gen_random_uuid()::text,p_shop_id,v_prev_inv_num,v_id,1,now(),'Opening balance',v_opening,0,0,v_opening,v_opening,false,now());
      end if;
      -- if partially paid, don't overwrite; keep existing balance.
    elsif v_prev_inv_id is not null and v_prev_inv_amt = v_prev_inv_bal then
      delete from "PaymentDetail" where "invoiceId"=v_prev_inv_id and "shopId"=p_shop_id;
      delete from "Invoice" where id=v_prev_inv_id and "shopId"=p_shop_id;
    end if;
  else
    select b.id, b."billAmount", b.balance into v_prev_bill_id, v_prev_bill_amt, v_prev_bill_bal
    from "Bill" b where b."shopId"=p_shop_id and b."accountId"=v_id and b."billNumber"=v_id
    limit 1 for update;
    if v_opening > 0 then
      if v_prev_bill_id is not null and v_prev_bill_amt = v_prev_bill_bal then
        update "Bill" set balance=v_opening, "billAmount"=v_opening, "totalAmount"=v_opening, "billType"=1, paid=false, "updatedAt"=now() where id=v_prev_bill_id;
      elsif v_prev_bill_id is null then
        insert into "Bill"(id,"shopId","billNumber","accountId","billType","billDate","memo","totalAmount","vatAmount","discountAmount","billAmount","balance","paid","updatedAt")
        values (gen_random_uuid()::text,p_shop_id,v_id,v_id,1,now(),'Opening balance',v_opening,0,0,v_opening,v_opening,false,now());
      end if;
    elsif v_prev_bill_id is not null and v_prev_bill_amt = v_prev_bill_bal then
      delete from "BillPaymentDetail" where "billId"=v_prev_bill_id and "shopId"=p_shop_id;
      delete from "Bill" where id=v_prev_bill_id and "shopId"=p_shop_id;
    end if;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_id);
  return jsonb_build_object('ok', true, 'id', v_id);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'code', 'duplicate_code');
end;
$$;
-- Invoice save: add stock decrement on sales; restore on edit.
create or replace function hb_invoice_save(
  p_shop_id text, p_id text, p_account_id text, p_invoice_type integer,
  p_invoice_date timestamp, p_memo text, p_client text, p_details jsonb,
  p_amount_paid numeric default 0, p_receipt_no text default null
)
returns jsonb
language plpgsql
as $$
declare
  v_id text := nullif(btrim(coalesce(p_id,'')),'');
  v_account_id text;
  v_type integer := coalesce(p_invoice_type,1);
  v_date timestamp := coalesce(p_invoice_date, now());
  v_number integer;
  v_line jsonb;
  v_ord integer := 0;
  v_count integer := 0;
  v_line_amount numeric;
  v_line_vat numeric;
  v_line_discount numeric;
  v_total numeric := 0;
  v_vat numeric := 0;
  v_discount numeric := 0;
  v_invoice_amount numeric;
  v_paid_before numeric;
  v_balance numeric;
  v_paid boolean;
  v_payment_id text;
  v_amount_paid numeric := round(greatest(coalesce(p_amount_paid,0),0),2);
  v_applied numeric := 0;
  v_unused numeric := 0;
  v_old record;
  v_qty numeric;
  v_free numeric;
  v_units integer;
begin
  if v_type not in (1,2,3,4) then return jsonb_build_object('ok',false,'code','bad_type'); end if;
  select a.id into v_account_id from "Account" a where a.id=nullif(btrim(coalesce(p_account_id,'')),'') and a."shopId"=p_shop_id;
  if v_account_id is null then return jsonb_build_object('ok',false,'code','account_required'); end if;
  if p_details is null or jsonb_typeof(p_details) <> 'array' or jsonb_array_length(p_details)=0 then
    return jsonb_build_object('ok',false,'code','no_items');
  end if;
  for v_line in select value from jsonb_array_elements(p_details) loop
    if jsonb_typeof(v_line)='object' and nullif(btrim(coalesce(v_line->>'itemName','')),'') is not null then v_count := v_count + 1; end if;
  end loop;
  if v_count = 0 then return jsonb_build_object('ok',false,'code','no_items'); end if;
  v_count := 0;

  if v_id is null then
    select (coalesce(max(i."invoiceNumber"),0)+1)::integer into v_number from "Invoice" i where i."shopId"=p_shop_id;
    insert into "Invoice"(id,"shopId","invoiceNumber","accountId","invoiceType","invoiceDate","client","memo","totalAmount","vatAmount","discountAmount","invoiceAmount","balance","paid","updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_number,v_account_id,v_type,v_date,nullif(btrim(coalesce(p_client,'')),''),nullif(btrim(coalesce(p_memo,'')),''),0,0,0,0,0,false,now())
    returning id into v_id;
  else
    select i."invoiceNumber" into v_number from "Invoice" i where i.id=v_id and i."shopId"=p_shop_id for update;
    if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;
    -- restore stock from old details before replacing
    for v_old in
      select d."itemName", d.batch, d.qty, coalesce(d."totalUnits",0) as units
      from "InvoiceDetail" d where d."invoiceId"=v_id and d."shopId"=p_shop_id
    loop
      perform hb_item_stock_upsert(p_shop_id, v_old."itemName", null, v_old.batch, coalesce(v_old.qty,0), v_old.units, null, null);
    end loop;
    delete from "InvoiceDetail" where "invoiceId"=v_id and "shopId"=p_shop_id;
    update "Invoice" set "accountId"=v_account_id,"invoiceType"=v_type,"invoiceDate"=v_date,"client"=nullif(btrim(coalesce(p_client,'')),''),"memo"=nullif(btrim(coalesce(p_memo,'')),''),"updatedAt"=now()
    where id=v_id and "shopId"=p_shop_id;
  end if;

  for v_line, v_ord in select value, ordinality from jsonb_array_elements(p_details) with ordinality loop
    if jsonb_typeof(v_line) <> 'object' or nullif(btrim(coalesce(v_line->>'itemName','')),'') is null then continue; end if;
    v_qty := coalesce(nullif(v_line->>'qty','')::numeric,0);
    v_free := coalesce(nullif(v_line->>'free','')::numeric,0);
    v_units := coalesce(nullif(btrim(coalesce(v_line->>'totalUnits','')),'')::integer,0);
    v_line_amount := round(v_qty * coalesce(nullif(v_line->>'rate','')::numeric,0),2);
    v_line_vat := round(v_line_amount * coalesce(nullif(v_line->>'vat','')::numeric,0)/100,2);
    v_line_discount := round((v_line_amount + v_line_vat) * coalesce(nullif(v_line->>'discount','')::numeric,0)/100,2);
    insert into "InvoiceDetail"(id,"shopId","invoiceId","itemName",pack,qty,"totalUnits",batch,mrp,"expDate",rate,discount,vat,amount,free,"hsnCode","sortOrder")
    values (gen_random_uuid()::text,p_shop_id,v_id,nullif(btrim(coalesce(v_line->>'itemName','')),''),nullif(btrim(coalesce(v_line->>'pack','')),''),v_qty,nullif(btrim(coalesce(v_line->>'totalUnits','')),'')::integer,nullif(btrim(coalesce(v_line->>'batch','')),''),nullif(v_line->>'mrp','')::numeric,nullif(v_line->>'expDate','')::timestamp,nullif(v_line->>'rate','')::numeric,nullif(v_line->>'discount','')::numeric,nullif(v_line->>'vat','')::numeric,v_line_amount,case when v_free=0 then null else v_free end,nullif(btrim(coalesce(v_line->>'hsnCode','')),''),(v_ord-1)::integer);
    -- sales decrement stock by sold qty (legacy reduced QTY/Units); free doesn't add stock here.
    perform hb_item_stock_reduce(p_shop_id, v_line->>'itemName', v_line->>'batch', v_qty, v_units);
    v_total := v_total + v_line_amount; v_vat := v_vat + v_line_vat; v_discount := v_discount + v_line_discount; v_count := v_count + 1;
  end loop;

  if v_count = 0 then return jsonb_build_object('ok',false,'code','no_items'); end if;
  v_total := round(v_total,2); v_vat := round(v_vat,2); v_discount := round(v_discount,2);
  v_invoice_amount := round(v_total + v_vat - v_discount, 2);
  select coalesce(round(sum(pd."amountPaid"),2),0) into v_paid_before from "PaymentDetail" pd where pd."invoiceId"=v_id and pd."shopId"=p_shop_id;

  v_applied := least(v_amount_paid, greatest(v_invoice_amount - v_paid_before,0));
  v_unused := round(v_amount_paid - v_applied,2);
  v_balance := round(v_invoice_amount - v_paid_before - v_applied,2);
  v_paid := v_balance <= 0 or v_type = 4;
  if v_paid then v_balance := 0; end if;

  if v_amount_paid > 0 then
    v_payment_id := gen_random_uuid()::text;
    insert into "Payment"(id,"shopId","payeeId",amount,"payMethod",retainer,"retainerAmount",memo,"paymentDate","receiptNo","updatedAt")
    values (v_payment_id,p_shop_id,v_account_id,v_amount_paid,1,v_unused>0,v_unused,nullif(btrim(coalesce(p_memo,'')),''),v_date,nullif(btrim(coalesce(p_receipt_no,'')),''),now());
    if v_applied > 0 then
      insert into "PaymentDetail"(id,"shopId","paymentId","invoiceId","invoiceNumber","amountPaid","invoiceBalance")
      values (gen_random_uuid()::text,p_shop_id,v_payment_id,v_id,v_number,v_applied,v_balance);
    end if;
    if v_unused > 0 then
      update "Account" set "retainerAvailable"="retainerAvailable"+v_unused, "updatedAt"=now() where id=v_account_id and "shopId"=p_shop_id;
    end if;
  end if;

  update "Invoice" set "totalAmount"=v_total,"vatAmount"=v_vat,"discountAmount"=v_discount,"invoiceAmount"=v_invoice_amount,"balance"=v_balance,"paid"=v_paid,"updatedAt"=now()
  where id=v_id and "shopId"=p_shop_id;
  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true,'id',v_id,'invoice_number',v_number,'invoice_amount',v_invoice_amount,'balance',v_balance,'retainer',v_unused);
end;
$$;
-- Invoice delete: restore stock before removing invoice.
create or replace function hb_invoice_delete(p_shop_id text, p_id text)
returns jsonb
language plpgsql
as $$
declare
  v_account_id text;
  v_pay record;
  v_old record;
begin
  select i."accountId" into v_account_id
  from "Invoice" i where i.id=p_id and i."shopId"=p_shop_id for update;
  if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;

  for v_old in
    select d."itemName", d.batch, d.qty, coalesce(d."totalUnits",0) as units
    from "InvoiceDetail" d where d."invoiceId"=p_id and d."shopId"=p_shop_id
  loop
    perform hb_item_stock_upsert(p_shop_id, v_old."itemName", null, v_old.batch, coalesce(v_old.qty,0), v_old.units, null, null);
  end loop;

  for v_pay in
    select pd."paymentId" as payment_id, round(sum(pd."amountPaid"),2) as amt
    from "PaymentDetail" pd where pd."invoiceId"=p_id and pd."shopId"=p_shop_id
    group by pd."paymentId"
  loop
    update "Payment" set "retainerAmount"=round(coalesce("retainerAmount",0)+v_pay.amt,2), retainer=true, "updatedAt"=now()
    where id=v_pay.payment_id and "shopId"=p_shop_id;
    update "Account" set "retainerAvailable"=round(coalesce("retainerAvailable",0)+v_pay.amt,2), "updatedAt"=now()
    where id=v_account_id and "shopId"=p_shop_id;
  end loop;

  delete from "PaymentDetail" where "invoiceId"=p_id and "shopId"=p_shop_id;
  delete from "Payment" p where p."shopId"=p_shop_id and p."payeeId"=v_account_id and coalesce(p."retainerAmount",0)<=0
    and not exists (select 1 from "PaymentDetail" pd where pd."paymentId"=p.id);
  delete from "Invoice" where id=p_id and "shopId"=p_shop_id;
  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true);
end;
$$;

-- fix invoice next number to ignore opening-balance negatives
create or replace function hb_invoice_next_number(p_shop_id text)
returns integer language sql stable as $$
  select (coalesce(max(case when i."invoiceNumber" > 0 then i."invoiceNumber" end), 0) + 1)::integer
  from "Invoice" i where i."shopId" = p_shop_id;
$$;

create or replace function hb_invoice_save(
  p_shop_id text, p_id text, p_account_id text, p_invoice_type integer,
  p_invoice_date timestamp, p_memo text, p_client text, p_details jsonb,
  p_amount_paid numeric default 0, p_receipt_no text default null
)
returns jsonb language plpgsql as $$
declare
  v_id text := nullif(btrim(coalesce(p_id,'')),'');
  v_account_id text;
  v_type integer := coalesce(p_invoice_type,1);
  v_date timestamp := coalesce(p_invoice_date, now());
  v_number integer;
  v_line jsonb;
  v_ord integer := 0;
  v_count integer := 0;
  v_line_amount numeric;
  v_line_vat numeric;
  v_line_discount numeric;
  v_total numeric := 0;
  v_vat numeric := 0;
  v_discount numeric := 0;
  v_invoice_amount numeric;
  v_paid_before numeric;
  v_balance numeric;
  v_paid boolean;
  v_payment_id text;
  v_amount_paid numeric := round(greatest(coalesce(p_amount_paid,0),0),2);
  v_applied numeric := 0;
  v_unused numeric := 0;
  v_old record;
  v_qty numeric;
  v_free numeric;
  v_units integer;
begin
  if v_type not in (1,2,3,4) then return jsonb_build_object('ok',false,'code','bad_type'); end if;
  select a.id into v_account_id from "Account" a where a.id=nullif(btrim(coalesce(p_account_id,'')),'') and a."shopId"=p_shop_id;
  if v_account_id is null then return jsonb_build_object('ok',false,'code','account_required'); end if;
  if p_details is null or jsonb_typeof(p_details) <> 'array' or jsonb_array_length(p_details)=0 then
    return jsonb_build_object('ok',false,'code','no_items');
  end if;
  for v_line in select value from jsonb_array_elements(p_details) loop
    if jsonb_typeof(v_line)='object' and nullif(btrim(coalesce(v_line->>'itemName','')),'') is not null then v_count := v_count + 1; end if;
  end loop;
  if v_count = 0 then return jsonb_build_object('ok',false,'code','no_items'); end if;
  v_count := 0;

  if v_id is null then
    select (coalesce(max(case when i."invoiceNumber" > 0 then i."invoiceNumber" end),0)+1)::integer into v_number from "Invoice" i where i."shopId"=p_shop_id;
    insert into "Invoice"(id,"shopId","invoiceNumber","accountId","invoiceType","invoiceDate","client","memo","totalAmount","vatAmount","discountAmount","invoiceAmount","balance","paid","updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_number,v_account_id,v_type,v_date,nullif(btrim(coalesce(p_client,'')),''),nullif(btrim(coalesce(p_memo,'')),''),0,0,0,0,0,false,now())
    returning id into v_id;
  else
    select i."invoiceNumber" into v_number from "Invoice" i where i.id=v_id and i."shopId"=p_shop_id for update;
    if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;
    for v_old in
      select d."itemName", d.batch, d.qty, coalesce(d."totalUnits",0) as units
      from "InvoiceDetail" d where d."invoiceId"=v_id and d."shopId"=p_shop_id
    loop
      perform hb_item_stock_upsert(p_shop_id, v_old."itemName", null, v_old.batch, coalesce(v_old.qty,0), v_old.units, null, null);
    end loop;
    delete from "InvoiceDetail" where "invoiceId"=v_id and "shopId"=p_shop_id;
    update "Invoice" set "accountId"=v_account_id,"invoiceType"=v_type,"invoiceDate"=v_date,"client"=nullif(btrim(coalesce(p_client,'')),''),"memo"=nullif(btrim(coalesce(p_memo,'')),''),"updatedAt"=now()
    where id=v_id and "shopId"=p_shop_id;
  end if;

  for v_line, v_ord in select value, ordinality from jsonb_array_elements(p_details) with ordinality loop
    if jsonb_typeof(v_line) <> 'object' or nullif(btrim(coalesce(v_line->>'itemName','')),'') is null then continue; end if;
    v_qty := coalesce(nullif(v_line->>'qty','')::numeric,0);
    v_free := coalesce(nullif(v_line->>'free','')::numeric,0);
    v_units := coalesce(nullif(btrim(coalesce(v_line->>'totalUnits','')),'')::integer,0);
    v_line_amount := round(v_qty * coalesce(nullif(v_line->>'rate','')::numeric,0),2);
    v_line_vat := round(v_line_amount * coalesce(nullif(v_line->>'vat','')::numeric,0)/100,2);
    v_line_discount := round((v_line_amount + v_line_vat) * coalesce(nullif(v_line->>'discount','')::numeric,0)/100,2);
    insert into "InvoiceDetail"(id,"shopId","invoiceId","itemName",pack,qty,"totalUnits",batch,mrp,"expDate",rate,discount,vat,amount,free,"hsnCode","sortOrder")
    values (gen_random_uuid()::text,p_shop_id,v_id,nullif(btrim(coalesce(v_line->>'itemName','')),''),nullif(btrim(coalesce(v_line->>'pack','')),''),v_qty,nullif(btrim(coalesce(v_line->>'totalUnits','')),'')::integer,nullif(btrim(coalesce(v_line->>'batch','')),''),nullif(v_line->>'mrp','')::numeric,nullif(v_line->>'expDate','')::timestamp,nullif(v_line->>'rate','')::numeric,nullif(v_line->>'discount','')::numeric,nullif(v_line->>'vat','')::numeric,v_line_amount,case when v_free=0 then null else v_free end,nullif(btrim(coalesce(v_line->>'hsnCode','')),''),(v_ord-1)::integer);
    perform hb_item_stock_reduce(p_shop_id, v_line->>'itemName', v_line->>'batch', v_qty, v_units);
    v_total := v_total + v_line_amount; v_vat := v_vat + v_line_vat; v_discount := v_discount + v_line_discount; v_count := v_count + 1;
  end loop;

  if v_count = 0 then return jsonb_build_object('ok',false,'code','no_items'); end if;
  v_total := round(v_total,2); v_vat := round(v_vat,2); v_discount := round(v_discount,2);
  v_invoice_amount := round(v_total + v_vat - v_discount, 2);
  select coalesce(round(sum(pd."amountPaid"),2),0) into v_paid_before from "PaymentDetail" pd where pd."invoiceId"=v_id and pd."shopId"=p_shop_id;

  v_applied := least(v_amount_paid, greatest(v_invoice_amount - v_paid_before,0));
  v_unused := round(v_amount_paid - v_applied,2);
  v_balance := round(v_invoice_amount - v_paid_before - v_applied,2);
  v_paid := v_balance <= 0 or v_type = 4;
  if v_paid then v_balance := 0; end if;

  if v_amount_paid > 0 then
    v_payment_id := gen_random_uuid()::text;
    insert into "Payment"(id,"shopId","payeeId",amount,"payMethod",retainer,"retainerAmount",memo,"paymentDate","receiptNo","updatedAt")
    values (v_payment_id,p_shop_id,v_account_id,v_amount_paid,1,v_unused>0,v_unused,nullif(btrim(coalesce(p_memo,'')),''),v_date,nullif(btrim(coalesce(p_receipt_no,'')),''),now());
    if v_applied > 0 then
      insert into "PaymentDetail"(id,"shopId","paymentId","invoiceId","invoiceNumber","amountPaid","invoiceBalance")
      values (gen_random_uuid()::text,p_shop_id,v_payment_id,v_id,v_number,v_applied,v_balance);
    end if;
    if v_unused > 0 then
      update "Account" set "retainerAvailable"="retainerAvailable"+v_unused, "updatedAt"=now() where id=v_account_id and "shopId"=p_shop_id;
    end if;
  end if;

  update "Invoice" set "totalAmount"=v_total,"vatAmount"=v_vat,"discountAmount"=v_discount,"invoiceAmount"=v_invoice_amount,"balance"=v_balance,"paid"=v_paid,"updatedAt"=now()
  where id=v_id and "shopId"=p_shop_id;
  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true,'id',v_id,'invoice_number',v_number,'invoice_amount',v_invoice_amount,'balance',v_balance,'retainer',v_unused);
end;
$$;
create or replace function hb_invoices_list(p_shop_id text, p_filter text default 'all', p_search text default '')
returns table(
  id text, invoice_number integer, invoice_type integer, invoice_date timestamp, account_id text, account_code text, account_name text,
  total_amount numeric, vat_amount numeric, discount_amount numeric, invoice_amount numeric, paid_amount numeric, balance numeric, paid boolean, memo text, client text, detail_count integer
) language sql stable as $$
  select
    i."id", i."invoiceNumber", i."invoiceType", i."invoiceDate", i."accountId", a."code",
    coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code") as account_name,
    i."totalAmount", i."vatAmount", i."discountAmount", i."invoiceAmount",
    coalesce((select round(sum(pd."amountPaid"),2) from "PaymentDetail" pd where pd."invoiceId"=i."id" and pd."shopId"=i."shopId"),0) as paid_amount,
    i."balance", i."paid", i."memo", i."client",
    (select count(*)::integer from "InvoiceDetail" d where d."invoiceId"=i."id")
  from "Invoice" i
  join "Account" a on a."id"=i."accountId"
  where i."shopId"=p_shop_id
    and i."invoiceNumber" > 0
    and (coalesce(p_filter,'all')='all' or (p_filter='paid' and i."paid") or (p_filter='unpaid' and not i."paid"))
    and (coalesce(p_search,'')='' or cast(i."invoiceNumber" as text) ilike '%'||p_search||'%' or coalesce(i."memo",'') ilike '%'||p_search||'%' or coalesce(i."client",'') ilike '%'||p_search||'%' or a."code" ilike '%'||p_search||'%' or coalesce(a."firstName",'') ilike '%'||p_search||'%' or coalesce(a."lastName",'') ilike '%'||p_search||'%' or coalesce(a."parent",'') ilike '%'||p_search||'%')
  order by i."invoiceNumber" desc;
$$;

create or replace function hb_bills_list(p_shop_id text, p_filter text default 'all', p_search text default '')
returns table(
  id text, bill_number text, bill_type integer, bill_date timestamp, account_id text, account_code text, account_name text,
  total_amount numeric, vat_amount numeric, discount_amount numeric, bill_amount numeric, paid_amount numeric, balance numeric, paid boolean, memo text, client text, detail_count integer
) language sql stable as $$
  select
    b."id", b."billNumber", b."billType", b."billDate", b."accountId", a."code",
    coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code") as account_name,
    b."totalAmount", b."vatAmount", b."discountAmount", b."billAmount",
    coalesce((select round(sum(bpd."amountPaid"),2) from "BillPaymentDetail" bpd where bpd."billId"=b."id" and bpd."shopId"=b."shopId"),0) as paid_amount,
    b."balance", b."paid", b."memo", b."client",
    (select count(*)::integer from "BillDetail" d where d."billId"=b."id")
  from "Bill" b
  join "Account" a on a."id"=b."accountId"
  where b."shopId"=p_shop_id
    and b."billNumber" <> b."accountId"
    and (coalesce(p_filter,'all')='all' or (p_filter='paid' and b."paid") or (p_filter='unpaid' and not b."paid"))
    and (coalesce(p_search,'')='' or b."billNumber" ilike '%'||p_search||'%' or coalesce(b."memo",'') ilike '%'||p_search||'%' or coalesce(b."client",'') ilike '%'||p_search||'%' or a."code" ilike '%'||p_search||'%' or coalesce(a."firstName",'') ilike '%'||p_search||'%' or coalesce(a."lastName",'') ilike '%'||p_search||'%' or coalesce(a."parent",'') ilike '%'||p_search||'%')
  order by b."billDate" desc, b."billNumber" desc;
$$;
create or replace function hb_report_sales(p_shop_id text)
returns table(invoice_count integer, paid_count integer, unpaid_count integer, total_amount numeric, total_vat numeric, total_discount numeric, invoice_amount numeric, balance numeric)
language sql stable as $$
  select count(*)::int, count(*) filter (where paid)::int, count(*) filter (where not paid)::int,
    coalesce(round(sum("totalAmount"),2),0), coalesce(round(sum("vatAmount"),2),0), coalesce(round(sum("discountAmount"),2),0),
    coalesce(round(sum("invoiceAmount"),2),0), coalesce(round(sum(balance),2),0)
  from "Invoice" where "shopId"=p_shop_id and "invoiceNumber" > 0;
$$;
create or replace function hb_report_purchases(p_shop_id text)
returns table(bill_count integer, paid_count integer, unpaid_count integer, total_amount numeric, total_vat numeric, total_discount numeric, bill_amount numeric, balance numeric)
language sql stable as $$
  select count(*)::int, count(*) filter (where paid)::int, count(*) filter (where not paid)::int,
    coalesce(round(sum("totalAmount"),2),0), coalesce(round(sum("vatAmount"),2),0), coalesce(round(sum("discountAmount"),2),0),
    coalesce(round(sum("billAmount"),2),0), coalesce(round(sum(balance),2),0)
  from "Bill" b where b."shopId"=p_shop_id and b."billNumber" <> b."accountId";
$$;
create or replace function hb_payment_open_docs(p_shop_id text, p_kind text, p_account_id text)
returns table(doc_id text, doc_number text, doc_date timestamp, doc_amount numeric, balance numeric)
language sql stable as $$
  select i.id, i."invoiceNumber"::text, i."invoiceDate", i."invoiceAmount", i.balance
  from "Invoice" i
  where i."shopId" = p_shop_id and i."accountId" = p_account_id and i.balance > 0 and not i.paid and i."invoiceType" <> 4 and coalesce(p_kind,'customer')='customer' and i."invoiceNumber" > 0
  union all
  select b.id, b."billNumber", b."billDate", b."billAmount", b.balance
  from "Bill" b
  where b."shopId" = p_shop_id and b."accountId" = p_account_id and b.balance > 0 and not b.paid and coalesce(p_kind,'customer')='distributor' and b."billNumber" <> b."accountId"
  order by 3,2;
$$;

create or replace function hb_bill_next_number(p_shop_id text)
returns text language sql stable as $$
  select (
    coalesce(max(
      case when b."billNumber" ~ '^[0-9]+$' and b."billNumber" <> b."accountId" then b."billNumber"::bigint end
    ), 0) + 1
  )::text
  from "Bill" b
  where b."shopId" = p_shop_id;
$$;
-- fix opening invoice number to negative when >=0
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
  v_prev_inv_id text;
  v_prev_inv_num integer;
  v_prev_inv_amt numeric := 0;
  v_prev_inv_bal numeric := 0;
  v_prev_bill_id text;
  v_prev_bill_amt numeric := 0;
  v_prev_bill_bal numeric := 0;
begin
  if v_type not in ('CUSTOMER', 'DISTRIBUTOR') then return jsonb_build_object('ok', false, 'code', 'bad_type'); end if;
  if v_first = '' or v_last = '' then return jsonb_build_object('ok', false, 'code', 'name_required'); end if;
  v_is_customer := v_type = 'CUSTOMER';
  v_entity_type := case when v_is_customer then 1 else 2 end;
  v_domain := v_type::"EntityDomain";

  select g.id into v_group_id from "Group" g where g.id = nullif(btrim(coalesce(p_group_id, '')), '') and g."shopId" = p_shop_id and g.domain = v_domain;
  if v_group_id is null then
    select g.id into v_group_id from "Group" g where g."shopId" = p_shop_id and g.domain = v_domain
      and g.name = case when v_is_customer then 'ALL CUSTOMERS' else 'ALL DISTRIBUTORS' end limit 1;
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
    insert into "Account"(id,"shopId",code,salutation,"firstName","middleName","lastName",parent,"groupId","isCustomer",status,website,memo,"updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_code,nullif(btrim(coalesce(p_salutation,'')),''),v_first,nullif(btrim(coalesce(p_middle_name,'')),''),v_last,nullif(btrim(coalesce(p_parent,'')),''),v_group_id,v_is_customer,coalesce(p_status,1),nullif(btrim(coalesce(p_website,'')),''),nullif(btrim(coalesce(p_memo,'')),''),now())
    returning id into v_id;
  else
    update "Account" set code=v_code,salutation=nullif(btrim(coalesce(p_salutation,'')),''),"firstName"=v_first,"middleName"=nullif(btrim(coalesce(p_middle_name,'')),''),"lastName"=v_last,parent=nullif(btrim(coalesce(p_parent,'')),''),"groupId"=v_group_id,"isCustomer"=v_is_customer,status=coalesce(p_status,1),website=nullif(btrim(coalesce(p_website,'')),''),memo=nullif(btrim(coalesce(p_memo,'')),''),"updatedAt"=now()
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

  if v_is_customer then
    select i.id, i."invoiceAmount", i.balance into v_prev_inv_id, v_prev_inv_amt, v_prev_inv_bal
    from "Invoice" i where i."shopId"=p_shop_id and i."accountId"=v_id and i."invoiceNumber" < 0
    order by i."updatedAt" desc limit 1 for update;
    if v_opening > 0 then
      if v_prev_inv_id is not null and v_prev_inv_amt = v_prev_inv_bal then
        update "Invoice" set balance=v_opening, "invoiceAmount"=v_opening, "totalAmount"=v_opening, "invoiceType"=1, paid=false, "updatedAt"=now() where id=v_prev_inv_id;
      elsif v_prev_inv_id is null then
        select coalesce(min(i."invoiceNumber"),0)-1 into v_prev_inv_num from "Invoice" i where i."shopId"=p_shop_id and i."invoiceNumber" < 0;
        if v_prev_inv_num >= 0 then v_prev_inv_num := -1; end if;
        insert into "Invoice"(id,"shopId","invoiceNumber","accountId","invoiceType","invoiceDate","memo","totalAmount","vatAmount","discountAmount","invoiceAmount","balance","paid","updatedAt")
        values (gen_random_uuid()::text,p_shop_id,v_prev_inv_num,v_id,1,now(),'Opening balance',v_opening,0,0,v_opening,v_opening,false,now());
      end if;
    elsif v_prev_inv_id is not null and v_prev_inv_amt = v_prev_inv_bal then
      delete from "PaymentDetail" where "invoiceId"=v_prev_inv_id and "shopId"=p_shop_id;
      delete from "Invoice" where id=v_prev_inv_id and "shopId"=p_shop_id;
    end if;
  else
    select b.id, b."billAmount", b.balance into v_prev_bill_id, v_prev_bill_amt, v_prev_bill_bal
    from "Bill" b where b."shopId"=p_shop_id and b."accountId"=v_id and b."billNumber"=v_id
    limit 1 for update;
    if v_opening > 0 then
      if v_prev_bill_id is not null and v_prev_bill_amt = v_prev_bill_bal then
        update "Bill" set balance=v_opening, "billAmount"=v_opening, "totalAmount"=v_opening, "billType"=1, paid=false, "updatedAt"=now() where id=v_prev_bill_id;
      elsif v_prev_bill_id is null then
        insert into "Bill"(id,"shopId","billNumber","accountId","billType","billDate","memo","totalAmount","vatAmount","discountAmount","billAmount","balance","paid","updatedAt")
        values (gen_random_uuid()::text,p_shop_id,v_id,v_id,1,now(),'Opening balance',v_opening,0,0,v_opening,v_opening,false,now());
      end if;
    elsif v_prev_bill_id is not null and v_prev_bill_amt = v_prev_bill_bal then
      delete from "BillPaymentDetail" where "billId"=v_prev_bill_id and "shopId"=p_shop_id;
      delete from "Bill" where id=v_prev_bill_id and "shopId"=p_shop_id;
    end if;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_id);
  return jsonb_build_object('ok', true, 'id', v_id);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'code', 'duplicate_code');
end;
$$;
