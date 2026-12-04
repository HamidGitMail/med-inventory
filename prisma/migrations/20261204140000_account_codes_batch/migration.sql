-- Account codes: auto-generated from C-1000 (customers) / D-1000 (distributors),
-- always uppercase. Batch numbers are stored uppercase.

create or replace function hb_account_next_code(p_shop_id text, p_is_customer boolean)
returns text language plpgsql stable as $$
declare
  v_prefix text := case when p_is_customer then 'C' else 'D' end;
  v_next integer;
  v_code text;
begin
  select coalesce(max(substring(a.code from '([0-9]+)$')::integer), 999) + 1 into v_next
  from "Account" a
  where a."shopId" = p_shop_id and a."isCustomer" = p_is_customer
    and a.code ~ ('^' || v_prefix || '-[0-9]+$');
  loop
    v_code := v_prefix || '-' || v_next::text;
    exit when not exists (select 1 from "Account" a where a."shopId" = p_shop_id and a.code = v_code);
    v_next := v_next + 1;
  end loop;
  return v_code;
end;
$$;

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
  v_code        text := upper(btrim(coalesce(p_code, '')));
  v_group_id    text;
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
    v_code := hb_account_next_code(p_shop_id, v_is_customer);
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

-- Existing data: uppercase codes and batch numbers.
update "Account" set code = upper(code) where code <> upper(code);
update "ItemStock" set batch = upper(batch) where batch is not null and batch <> upper(batch);
update "ItemPriceTax" set batch = upper(batch) where batch is not null and batch <> upper(batch);
update "InvoiceDetail" set batch = upper(batch) where batch is not null and batch <> upper(batch);
update "BillDetail" set batch = upper(batch) where batch is not null and batch <> upper(batch);
update "CustomerCreditNoteDetail" set batch = upper(batch) where batch is not null and batch <> upper(batch);
update "DistributorCreditNoteDetail" set batch = upper(batch) where batch is not null and batch <> upper(batch);
update "StoreReconciliation" set batch = upper(batch) where batch is not null and batch <> upper(batch);
