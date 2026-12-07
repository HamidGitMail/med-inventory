-- Credit notes (customer/distributor) + account balance/statement integration.

-- ---------------------------------------------------------------------------
-- Customer credit notes
-- ---------------------------------------------------------------------------
create or replace function hb_customer_credit_notes_list(
  p_shop_id text, p_filter text default 'all', p_search text default '',
  p_from date default null, p_to date default null
) returns table(
  id text, credit_note_number integer, note_date timestamp, account_id text, account_code text, account_name text,
  total_amount numeric, vat_amount numeric, discount_amount numeric, note_amount numeric, balance numeric, paid boolean, memo text, client text, detail_count integer
) language sql stable as $$
  select cn.id, cn."creditNoteNumber", cn."noteDate", cn."accountId", a.code,
    coalesce(nullif(btrim(concat_ws(' ', a.salutation, a."firstName", a."middleName", a."lastName")), ''), a.parent, a.code) as account_name,
    cn."totalAmount", cn."vatAmount", cn."discountAmount", cn."invoiceAmount",
    cn.balance, cn.paid, cn.memo, cn.client,
    (select count(*)::integer from "CustomerCreditNoteDetail" d where d."noteId"=cn.id)
  from "CustomerCreditNote" cn
  join "Account" a on a.id = cn."accountId"
  where cn."shopId" = p_shop_id
    and (coalesce(p_filter,'all')='all' or (p_filter='paid' and cn.paid) or (p_filter='unpaid' and not cn.paid))
    and (coalesce(p_search,'')='' or cast(cn."creditNoteNumber" as text) ilike '%'||p_search||'%' or coalesce(cn.memo,'') ilike '%'||p_search||'%' or coalesce(cn.client,'') ilike '%'||p_search||'%' or a.code ilike '%'||p_search||'%' or coalesce(a."firstName",'') ilike '%'||p_search||'%' or coalesce(a."lastName",'') ilike '%'||p_search||'%' or coalesce(a.parent,'') ilike '%'||p_search||'%')
    and (p_from is null or cn."noteDate"::date >= p_from)
    and (p_to is null or cn."noteDate"::date <= p_to)
  order by cn."creditNoteNumber" desc;
$$;

create or replace function hb_customer_credit_note_get(p_shop_id text, p_id text)
returns table(
  id text, credit_note_number integer, note_date timestamp, account_id text, account_code text, account_name text,
  total_amount numeric, vat_amount numeric, discount_amount numeric, note_amount numeric, balance numeric, paid boolean, memo text, client text
) language sql stable as $$
  select cn.id, cn."creditNoteNumber", cn."noteDate", cn."accountId", a.code,
    coalesce(nullif(btrim(concat_ws(' ', a.salutation, a."firstName", a."middleName", a."lastName")), ''), a.parent, a.code),
    cn."totalAmount", cn."vatAmount", cn."discountAmount", cn."invoiceAmount", cn.balance, cn.paid, cn.memo, cn.client
  from "CustomerCreditNote" cn join "Account" a on a.id=cn."accountId"
  where cn."shopId"=p_shop_id and cn.id=p_id;
$$;

create or replace function hb_customer_credit_note_details(p_shop_id text, p_note_id text)
returns table(
  id text, item_name text, pack text, qty numeric, total_units integer, batch text, mrp numeric, exp_date timestamp, discount numeric, vat numeric, amount numeric
) language sql stable as $$
  select d.id, d."itemName", d.pack, d.qty, d."totalUnits", d.batch, d.mrp, d."expDate", d.discount, d.vat, d.amount
  from "CustomerCreditNoteDetail" d where d."shopId"=p_shop_id and d."noteId"=p_note_id order by d.id asc;
$$;

create or replace function hb_next_customer_credit_note_number(p_shop_id text)
returns integer language sql stable as $$
  select coalesce(max("creditNoteNumber"),0)+1 from "CustomerCreditNote" where "shopId"=p_shop_id;
$$;

create or replace function hb_customer_credit_note_save(
  p_shop_id text, p_id text, p_account_id text, p_note_date timestamp, p_memo text, p_client text, p_lines jsonb
) returns jsonb language plpgsql as $$
declare
  v_id text := nullif(btrim(coalesce(p_id,'')),'');
  v_account_id text;
  v_number integer;
  v_total numeric := 0; v_vat numeric := 0; v_discount numeric := 0; v_amount numeric := 0;
  v_line jsonb; v_qty numeric; v_rate numeric; v_line_vat numeric; v_line_discount numeric; v_line_amount numeric;
begin
  select a.id into v_account_id from "Account" a where a.id=nullif(btrim(coalesce(p_account_id,'')),'') and a."shopId"=p_shop_id and a."isCustomer";
  if v_account_id is null then return jsonb_build_object('ok',false,'code','account_required'); end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines)=0 then return jsonb_build_object('ok',false,'code','no_items'); end if;

  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_qty := coalesce((v_line->>'qty')::numeric,0);
    v_rate := coalesce((v_line->>'rate')::numeric, coalesce((v_line->>'mrp')::numeric,0));
    if v_qty <= 0 then return jsonb_build_object('ok',false,'code','bad_line'); end if;
    v_line_amount := round(v_qty * v_rate, 2);
    v_line_vat := round(v_line_amount * coalesce((v_line->>'vat')::numeric,0) / 100, 2);
    v_line_discount := round((v_line_amount + v_line_vat) * coalesce((v_line->>'discount')::numeric,0) / 100, 2);
    v_total := v_total + v_line_amount;
    v_vat := v_vat + v_line_vat;
    v_discount := v_discount + v_line_discount;
  end loop;
  v_amount := round(v_total + v_vat - v_discount, 2);

  if v_id is null then
    v_number := (select coalesce(max("creditNoteNumber"),0)+1 from "CustomerCreditNote" where "shopId"=p_shop_id);
    insert into "CustomerCreditNote"(id,"shopId","creditNoteNumber","accountId","totalAmount","discountAmount","vatAmount","invoiceAmount",balance,paid,"noteDate",client,memo,"updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_number,v_account_id,round(v_total,2),round(v_discount,2),round(v_vat,2),v_amount,v_amount,false,coalesce(p_note_date,now()),nullif(btrim(coalesce(p_client,'')),''),nullif(btrim(coalesce(p_memo,'')),''),now())
    returning id into v_id;
  else
    if not exists(select 1 from "CustomerCreditNote" where id=v_id and "shopId"=p_shop_id) then return jsonb_build_object('ok',false,'code','not_found'); end if;
    delete from "CustomerCreditNoteDetail" where "noteId"=v_id and "shopId"=p_shop_id;
    update "CustomerCreditNote" set "accountId"=v_account_id,"totalAmount"=round(v_total,2),"discountAmount"=round(v_discount,2),"vatAmount"=round(v_vat,2),"invoiceAmount"=v_amount,balance=v_amount,paid=false,"noteDate"=coalesce(p_note_date,now()),client=nullif(btrim(coalesce(p_client,'')),''),memo=nullif(btrim(coalesce(p_memo,'')),''),"updatedAt"=now()
    where id=v_id and "shopId"=p_shop_id
    returning "creditNoteNumber" into v_number;
  end if;

  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_qty := coalesce((v_line->>'qty')::numeric,0);
    v_rate := coalesce((v_line->>'rate')::numeric, coalesce((v_line->>'mrp')::numeric,0));
    v_line_amount := round(v_qty * v_rate, 2);
    v_line_vat := round(v_line_amount * coalesce((v_line->>'vat')::numeric,0) / 100, 2);
    v_line_discount := round((v_line_amount + v_line_vat) * coalesce((v_line->>'discount')::numeric,0) / 100, 2);
    insert into "CustomerCreditNoteDetail"(id,"shopId","noteId","itemName",pack,qty,"totalUnits",batch,mrp,"expDate",discount,vat,amount)
    values (gen_random_uuid()::text,p_shop_id,v_id,nullif(btrim(coalesce(v_line->>'itemName','')),''),nullif(btrim(coalesce(v_line->>'pack','')),''),v_qty,nullif((v_line->>'totalUnits')::int,0),nullif(btrim(coalesce(v_line->>'batch','')),''),nullif((v_line->>'mrp')::numeric,0),nullif(v_line->>'expDate','')::timestamp,nullif((v_line->>'discount')::numeric,0),nullif((v_line->>'vat')::numeric,0),round(v_line_amount + v_line_vat - v_line_discount,2));
  end loop;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true,'id',v_id,'credit_note_number',v_number,'amount',v_amount);
end;
$$;

create or replace function hb_customer_credit_note_delete(p_shop_id text, p_id text)
returns jsonb language plpgsql as $$
declare v_account_id text;
begin
  select "accountId" into v_account_id from "CustomerCreditNote" where id=p_id and "shopId"=p_shop_id;
  if v_account_id is null then return jsonb_build_object('ok',false,'code','not_found'); end if;
  delete from "CustomerCreditNote" where id=p_id and "shopId"=p_shop_id;
  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Distributor credit notes
-- ---------------------------------------------------------------------------
create or replace function hb_distributor_credit_notes_list(
  p_shop_id text, p_filter text default 'all', p_search text default '',
  p_from date default null, p_to date default null
) returns table(
  id text, credit_note_number text, note_date timestamp, account_id text, account_code text, account_name text,
  total_amount numeric, vat_amount numeric, discount_amount numeric, note_amount numeric, balance numeric, paid boolean, memo text, detail_count integer
) language sql stable as $$
  select cn.id, cn."creditNoteNumber", cn."noteDate", cn."accountId", a.code,
    coalesce(nullif(btrim(concat_ws(' ', a.salutation, a."firstName", a."middleName", a."lastName")), ''), a.parent, a.code) as account_name,
    cn."totalAmount", cn."vatAmount", cn."discountAmount", cn."billAmount",
    cn.balance, cn.paid, cn.memo,
    (select count(*)::integer from "DistributorCreditNoteDetail" d where d."noteId"=cn.id)
  from "DistributorCreditNote" cn
  join "Account" a on a.id = cn."accountId"
  where cn."shopId" = p_shop_id
    and (coalesce(p_filter,'all')='all' or (p_filter='paid' and cn.paid) or (p_filter='unpaid' and not cn.paid))
    and (coalesce(p_search,'')='' or cn."creditNoteNumber" ilike '%'||p_search||'%' or coalesce(cn.memo,'') ilike '%'||p_search||'%' or a.code ilike '%'||p_search||'%' or coalesce(a."firstName",'') ilike '%'||p_search||'%' or coalesce(a."lastName",'') ilike '%'||p_search||'%' or coalesce(a.parent,'') ilike '%'||p_search||'%')
    and (p_from is null or cn."noteDate"::date >= p_from)
    and (p_to is null or cn."noteDate"::date <= p_to)
  order by cn."noteDate" desc, cn."creditNoteNumber" desc;
$$;

create or replace function hb_distributor_credit_note_get(p_shop_id text, p_id text)
returns table(
  id text, credit_note_number text, note_date timestamp, account_id text, account_code text, account_name text,
  total_amount numeric, vat_amount numeric, discount_amount numeric, note_amount numeric, balance numeric, paid boolean, memo text
) language sql stable as $$
  select cn.id, cn."creditNoteNumber", cn."noteDate", cn."accountId", a.code,
    coalesce(nullif(btrim(concat_ws(' ', a.salutation, a."firstName", a."middleName", a."lastName")), ''), a.parent, a.code),
    cn."totalAmount", cn."vatAmount", cn."discountAmount", cn."billAmount", cn.balance, cn.paid, cn.memo
  from "DistributorCreditNote" cn join "Account" a on a.id=cn."accountId"
  where cn."shopId"=p_shop_id and cn.id=p_id;
$$;

create or replace function hb_distributor_credit_note_details(p_shop_id text, p_note_id text)
returns table(
  id text, item_name text, pack text, qty numeric, total_units integer, batch text, mrp numeric, exp_date timestamp, rate numeric, discount numeric, vat numeric, amount numeric, free integer
) language sql stable as $$
  select d.id, d."itemName", d.pack, d.qty, d."totalUnits", d.batch, d.mrp, d."expDate", d.rate, d.discount, d.vat, d.amount, d.free
  from "DistributorCreditNoteDetail" d where d."shopId"=p_shop_id and d."noteId"=p_note_id order by d.id asc;
$$;

create or replace function hb_distributor_credit_note_save(
  p_shop_id text, p_id text, p_account_id text, p_note_number text, p_note_date timestamp, p_memo text, p_lines jsonb
) returns jsonb language plpgsql as $$
declare
  v_id text := nullif(btrim(coalesce(p_id,'')),'');
  v_account_id text;
  v_number text := nullif(btrim(coalesce(p_note_number,'')),'');
  v_total numeric := 0; v_vat numeric := 0; v_discount numeric := 0; v_amount numeric := 0;
  v_line jsonb; v_qty numeric; v_rate numeric; v_line_vat numeric; v_line_discount numeric; v_line_amount numeric;
begin
  select a.id into v_account_id from "Account" a where a.id=nullif(btrim(coalesce(p_account_id,'')),'') and a."shopId"=p_shop_id and not a."isCustomer";
  if v_account_id is null then return jsonb_build_object('ok',false,'code','account_required'); end if;
  if v_number is null then return jsonb_build_object('ok',false,'code','number_required'); end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines)=0 then return jsonb_build_object('ok',false,'code','no_items'); end if;
  if exists(select 1 from "DistributorCreditNote" n where n."shopId"=p_shop_id and n."creditNoteNumber"=v_number and (v_id is null or n.id <> v_id)) then
    return jsonb_build_object('ok',false,'code','duplicate_number');
  end if;

  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_qty := coalesce((v_line->>'qty')::numeric,0);
    v_rate := coalesce((v_line->>'rate')::numeric, coalesce((v_line->>'mrp')::numeric,0));
    if v_qty <= 0 then return jsonb_build_object('ok',false,'code','bad_line'); end if;
    v_line_amount := round(v_qty * v_rate, 2);
    v_line_vat := round(v_line_amount * coalesce((v_line->>'vat')::numeric,0) / 100, 2);
    v_line_discount := round((v_line_amount + v_line_vat) * coalesce((v_line->>'discount')::numeric,0) / 100, 2);
    v_total := v_total + v_line_amount; v_vat := v_vat + v_line_vat; v_discount := v_discount + v_line_discount;
  end loop;
  v_amount := round(v_total + v_vat - v_discount, 2);

  if v_id is null then
    insert into "DistributorCreditNote"(id,"shopId","creditNoteNumber","accountId","totalAmount","discountAmount","vatAmount","billAmount",balance,paid,"noteDate",memo,"updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_number,v_account_id,round(v_total,2),round(v_discount,2),round(v_vat,2),v_amount,v_amount,false,coalesce(p_note_date,now()),nullif(btrim(coalesce(p_memo,'')),''),now())
    returning id into v_id;
  else
    if not exists(select 1 from "DistributorCreditNote" where id=v_id and "shopId"=p_shop_id) then return jsonb_build_object('ok',false,'code','not_found'); end if;
    delete from "DistributorCreditNoteDetail" where "noteId"=v_id and "shopId"=p_shop_id;
    update "DistributorCreditNote" set "creditNoteNumber"=v_number,"accountId"=v_account_id,"totalAmount"=round(v_total,2),"discountAmount"=round(v_discount,2),"vatAmount"=round(v_vat,2),"billAmount"=v_amount,balance=v_amount,paid=false,"noteDate"=coalesce(p_note_date,now()),memo=nullif(btrim(coalesce(p_memo,'')),''),"updatedAt"=now()
    where id=v_id and "shopId"=p_shop_id;
  end if;

  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_qty := coalesce((v_line->>'qty')::numeric,0);
    v_rate := coalesce((v_line->>'rate')::numeric, coalesce((v_line->>'mrp')::numeric,0));
    v_line_amount := round(v_qty * v_rate, 2);
    v_line_vat := round(v_line_amount * coalesce((v_line->>'vat')::numeric,0) / 100, 2);
    v_line_discount := round((v_line_amount + v_line_vat) * coalesce((v_line->>'discount')::numeric,0) / 100, 2);
    insert into "DistributorCreditNoteDetail"(id,"shopId","noteId","itemName",pack,qty,"totalUnits",batch,mrp,"expDate",rate,discount,vat,amount,free)
    values (gen_random_uuid()::text,p_shop_id,v_id,nullif(btrim(coalesce(v_line->>'itemName','')),''),nullif(btrim(coalesce(v_line->>'pack','')),''),v_qty,nullif((v_line->>'totalUnits')::int,0),nullif(btrim(coalesce(v_line->>'batch','')),''),nullif((v_line->>'mrp')::numeric,0),nullif(v_line->>'expDate','')::timestamp,nullif((v_line->>'rate')::numeric,0),nullif((v_line->>'discount')::numeric,0),nullif((v_line->>'vat')::numeric,0),round(v_line_amount + v_line_vat - v_line_discount,2),nullif((v_line->>'free')::int,0));
  end loop;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true,'id',v_id,'credit_note_number',v_number,'amount',v_amount);
end;
$$;

create or replace function hb_distributor_credit_note_delete(p_shop_id text, p_id text)
returns jsonb language plpgsql as $$
declare v_account_id text;
begin
  select "accountId" into v_account_id from "DistributorCreditNote" where id=p_id and "shopId"=p_shop_id;
  if v_account_id is null then return jsonb_build_object('ok',false,'code','not_found'); end if;
  delete from "DistributorCreditNote" where id=p_id and "shopId"=p_shop_id;
  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Account balance / statement now include credit notes
-- ---------------------------------------------------------------------------
create or replace function hb_account_recalc_balance(p_shop_id text, p_account_id text)
returns void language plpgsql as $$
declare v_opening numeric := 0; v_is_customer boolean := true; v_credit_note_total numeric := 0;
begin
  select coalesce(a."openingBalance",0), a."isCustomer" into v_opening, v_is_customer
  from "Account" a where a.id=p_account_id and a."shopId"=p_shop_id;
  if not found then return; end if;
  if v_is_customer then
    select coalesce(sum(cn."invoiceAmount"),0) into v_credit_note_total from "CustomerCreditNote" cn where cn."shopId"=p_shop_id and cn."accountId"=p_account_id;
    update "Account" a set balance = round(v_opening + coalesce((select sum(i.balance) from "Invoice" i where i."shopId"=p_shop_id and i."accountId"=p_account_id),0) - v_credit_note_total,2), "updatedAt"=now()
    where a.id=p_account_id and a."shopId"=p_shop_id;
  else
    select coalesce(sum(cn."billAmount"),0) into v_credit_note_total from "DistributorCreditNote" cn where cn."shopId"=p_shop_id and cn."accountId"=p_account_id;
    update "Account" a set balance = round(v_opening + coalesce((select sum(b.balance) from "Bill" b where b."shopId"=p_shop_id and b."accountId"=p_account_id),0) - v_credit_note_total,2), "updatedAt"=now()
    where a.id=p_account_id and a."shopId"=p_shop_id;
  end if;
end;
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
    select 'credit_note'::text, cn.id, cn."noteDate", ('CN-' || cn."creditNoteNumber"::text),
           (-cn."invoiceAmount")::numeric, cn.balance, cn.paid, null::integer, null::numeric
    from "CustomerCreditNote" cn
    join "Account" a on a.id = cn."accountId" and a."shopId" = cn."shopId"
    where cn."shopId" = p_shop_id and a.id = p_account_id and a."isCustomer"

    union all
    select 'document'::text, b.id, b."billDate", b."billNumber",
           b."billAmount", b.balance, b.paid, null::integer, null::numeric
    from "Bill" b
    join "Account" a on a.id = b."accountId" and a."shopId" = b."shopId"
    where b."shopId" = p_shop_id and a.id = p_account_id and not a."isCustomer" and b."billNumber" <> b."accountId"

    union all
    select 'credit_note'::text, cn.id, cn."noteDate", ('DCN-' || cn."creditNoteNumber"),
           (-cn."billAmount")::numeric, cn.balance, cn.paid, null::integer, null::numeric
    from "DistributorCreditNote" cn
    join "Account" a on a.id = cn."accountId" and a."shopId" = cn."shopId"
    where cn."shopId" = p_shop_id and a.id = p_account_id and not a."isCustomer"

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
