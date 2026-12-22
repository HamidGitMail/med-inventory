-- Credit note stock movements + payment/retainer integration.
-- Customer credit notes: return items → add to stock, credit amount to retainer or refund.
-- Distributor credit notes: return items → reduce stock, credit amount or receive payment.

-- 1. Update account balance recalc: only subtract UNPAID credit notes.
--    Paid (settled via retainer/refund) credit notes no longer affect balance.
create or replace function hb_account_recalc_balance(p_shop_id text, p_account_id text)
returns void language plpgsql as $$
declare v_opening numeric := 0; v_is_customer boolean := true; v_credit_note_total numeric := 0;
begin
  select coalesce(a."openingBalance",0), a."isCustomer" into v_opening, v_is_customer
  from "Account" a where a.id=p_account_id and a."shopId"=p_shop_id;
  if not found then return; end if;
  if v_is_customer then
    select coalesce(sum(cn."invoiceAmount"),0) into v_credit_note_total from "CustomerCreditNote" cn where cn."shopId"=p_shop_id and cn."accountId"=p_account_id and not cn.paid;
    update "Account" a set balance = round(v_opening + coalesce((select sum(i.balance) from "Invoice" i where i."shopId"=p_shop_id and i."accountId"=p_account_id),0) - v_credit_note_total,2), "updatedAt"=now()
    where a.id=p_account_id and a."shopId"=p_shop_id;
  else
    select coalesce(sum(cn."billAmount"),0) into v_credit_note_total from "DistributorCreditNote" cn where cn."shopId"=p_shop_id and cn."accountId"=p_account_id and not cn.paid;
    update "Account" a set balance = round(v_opening + coalesce((select sum(b.balance) from "Bill" b where b."shopId"=p_shop_id and b."accountId"=p_account_id),0) - v_credit_note_total,2), "updatedAt"=now()
    where a.id=p_account_id and a."shopId"=p_shop_id;
  end if;
end;
$$;

-- ============================================================================
-- CUSTOMER CREDIT NOTE SAVE (customer returns items → stock UP)
-- ============================================================================
create or replace function hb_customer_credit_note_save(
  p_shop_id text, p_id text, p_account_id text, p_note_date timestamp, p_memo text, p_client text, p_lines jsonb,
  p_amount_paid numeric default 0,
  p_receipt_no text default null,
  p_user_id text default null
) returns jsonb language plpgsql as $$
declare
  v_id text := nullif(btrim(coalesce(p_id,'')),'');
  v_account_id text;
  v_number integer;
  v_total numeric := 0; v_vat numeric := 0; v_discount numeric := 0; v_amount numeric := 0;
  v_line jsonb; v_qty numeric; v_rate numeric; v_line_vat numeric; v_line_discount numeric; v_line_amount numeric;
  v_units integer;
  v_is_edit boolean := false;
  v_amount_paid numeric := round(greatest(coalesce(p_amount_paid,0),0),2);
  v_cash_refund numeric := 0;
  v_to_retainer numeric := 0;
  v_payment_id text;
  v_old_amount numeric; v_old_refund numeric;
  -- delta stock
  v_old_qty numeric; v_old_units integer;
  v_delta_qty numeric; v_delta_units integer;
  v_match_id integer;
  v_rem record;
begin
  select a.id into v_account_id from "Account" a where a.id=nullif(btrim(coalesce(p_account_id,'')),'') and a."shopId"=p_shop_id and a."isCustomer" for update;
  if v_account_id is null then return jsonb_build_object('ok',false,'code','account_required'); end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines)=0 then return jsonb_build_object('ok',false,'code','no_items'); end if;

  -- Calculate totals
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

  v_cash_refund := round(least(v_amount_paid, v_amount), 2);
  v_to_retainer := round(v_amount - v_cash_refund, 2);

  if v_id is null then
    -- CREATE
    v_number := (select coalesce(max("creditNoteNumber"),0)+1 from "CustomerCreditNote" where "shopId"=p_shop_id);
    insert into "CustomerCreditNote"(id,"shopId","creditNoteNumber","accountId","totalAmount","discountAmount","vatAmount","invoiceAmount",balance,paid,"noteDate",client,memo,"updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_number,v_account_id,round(v_total,2),round(v_discount,2),round(v_vat,2),v_amount,0,true,coalesce(p_note_date,now()),nullif(btrim(coalesce(p_client,'')),''),nullif(btrim(coalesce(p_memo,'')),''),now())
    returning id into v_id;
  else
    -- EDIT
    v_is_edit := true;
    if not exists(select 1 from "CustomerCreditNote" where id=v_id and "shopId"=p_shop_id) then return jsonb_build_object('ok',false,'code','not_found'); end if;

    -- Reverse old retainer: old_retainer = old_amount - old_refund
    select cn."invoiceAmount" into v_old_amount from "CustomerCreditNote" cn where cn.id = v_id;
    select coalesce(p.amount, 0) into v_old_refund from "Payment" p where p."shopId" = p_shop_id and p."receiptNo" = 'CN:' || v_id limit 1;
    if v_old_refund is null then v_old_refund := 0; end if;
    update "Account" set "retainerAvailable" = round(greatest("retainerAvailable" - (v_old_amount - v_old_refund), 0), 2) where id = v_account_id and "shopId" = p_shop_id;
    -- Delete old refund payment
    delete from "Payment" where "shopId" = p_shop_id and "receiptNo" = 'CN:' || v_id;

    -- Snapshot old lines for delta stock
    create temp table _old_ccn_lines (
      rid serial primary key, item_key text, batch text, qty numeric, units integer, matched boolean default false
    ) on commit drop;
    insert into _old_ccn_lines (item_key, batch, qty, units)
    select lower(btrim(coalesce(d."itemName",''))), nullif(btrim(coalesce(d.batch,'')), ''), coalesce(d.qty, 0), coalesce(d."totalUnits", 0)
    from "CustomerCreditNoteDetail" d where d."noteId" = v_id and d."shopId" = p_shop_id;

    delete from "CustomerCreditNoteDetail" where "noteId"=v_id and "shopId"=p_shop_id;
    update "CustomerCreditNote" set "accountId"=v_account_id,"totalAmount"=round(v_total,2),"discountAmount"=round(v_discount,2),"vatAmount"=round(v_vat,2),"invoiceAmount"=v_amount,balance=0,paid=true,"noteDate"=coalesce(p_note_date,now()),client=nullif(btrim(coalesce(p_client,'')),''),memo=nullif(btrim(coalesce(p_memo,'')),''),"updatedAt"=now()
    where id=v_id and "shopId"=p_shop_id
    returning "creditNoteNumber" into v_number;
  end if;

  -- Insert lines + stock (customer return = ADD to stock)
  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_qty := coalesce((v_line->>'qty')::numeric,0);
    v_rate := coalesce((v_line->>'rate')::numeric, coalesce((v_line->>'mrp')::numeric,0));
    v_units := coalesce(nullif(btrim(coalesce(v_line->>'totalUnits','')),'')::integer, 0);
    v_line_amount := round(v_qty * v_rate, 2);
    v_line_vat := round(v_line_amount * coalesce((v_line->>'vat')::numeric,0) / 100, 2);
    v_line_discount := round((v_line_amount + v_line_vat) * coalesce((v_line->>'discount')::numeric,0) / 100, 2);

    insert into "CustomerCreditNoteDetail"(id,"shopId","noteId","itemName",pack,qty,"totalUnits",batch,mrp,"expDate",discount,vat,amount)
    values (gen_random_uuid()::text,p_shop_id,v_id,nullif(btrim(coalesce(v_line->>'itemName','')),''),nullif(btrim(coalesce(v_line->>'pack','')),''),v_qty,nullif(v_units,0),nullif(btrim(coalesce(v_line->>'batch','')),''),nullif((v_line->>'mrp')::numeric,0),nullif(v_line->>'expDate','')::timestamp,nullif((v_line->>'discount')::numeric,0),nullif((v_line->>'vat')::numeric,0),round(v_line_amount + v_line_vat - v_line_discount,2));

    if v_is_edit then
      select o.rid, o.qty, o.units into v_match_id, v_old_qty, v_old_units
      from _old_ccn_lines o
      where o.item_key = lower(btrim(coalesce(v_line->>'itemName','')))
        and ((o.batch is null and nullif(btrim(coalesce(v_line->>'batch','')),'') is null) or o.batch = nullif(btrim(coalesce(v_line->>'batch','')),''))
        and not o.matched
      order by o.rid limit 1;
      if found then
        update _old_ccn_lines set matched = true where rid = v_match_id;
        v_delta_qty := v_qty - v_old_qty;
        v_delta_units := v_units - v_old_units;
        if v_delta_qty > 0 then
          perform hb_item_stock_upsert(p_shop_id, v_line->>'itemName', v_line->>'pack', v_line->>'batch', v_delta_qty, greatest(v_delta_units, 0), nullif(v_line->>'mrp','')::numeric, nullif(v_line->>'expDate','')::timestamp);
        elsif v_delta_qty < 0 then
          perform hb_item_stock_reduce(p_shop_id, v_line->>'itemName', v_line->>'batch', abs(v_delta_qty), greatest(-v_delta_units, 0));
        end if;
      else
        perform hb_item_stock_upsert(p_shop_id, v_line->>'itemName', v_line->>'pack', v_line->>'batch', v_qty, v_units, nullif(v_line->>'mrp','')::numeric, nullif(v_line->>'expDate','')::timestamp);
      end if;
    else
      perform hb_item_stock_upsert(p_shop_id, v_line->>'itemName', v_line->>'pack', v_line->>'batch', v_qty, v_units, nullif(v_line->>'mrp','')::numeric, nullif(v_line->>'expDate','')::timestamp);
    end if;
  end loop;

  -- Reverse stock for old lines removed during edit
  if v_is_edit then
    for v_rem in select o.item_key, o.batch, o.qty, o.units from _old_ccn_lines o where not o.matched loop
      perform hb_item_stock_reduce(p_shop_id, v_rem.item_key, v_rem.batch, v_rem.qty, v_rem.units);
    end loop;
  end if;

  -- Cash refund payment
  if v_cash_refund > 0 then
    v_payment_id := gen_random_uuid()::text;
    insert into "Payment"(id,"shopId","payeeId",amount,"payMethod",retainer,"retainerAmount","creditSource","creditOriginal","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_payment_id,p_shop_id,v_account_id,v_cash_refund,1,false,0,'CREDIT_NOTE_REFUND',0,p_user_id,
            nullif(btrim(coalesce(p_memo,'')),''),coalesce(p_note_date,now()),'CN:'||v_id,now());
  end if;

  -- Remaining to retainer
  if v_to_retainer > 0 then
    update "Account" set "retainerAvailable" = round("retainerAvailable" + v_to_retainer, 2), "updatedAt" = now()
    where id = v_account_id and "shopId" = p_shop_id;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true,'id',v_id,'credit_note_number',v_number,'amount',v_amount,'retainer',v_to_retainer);
end;
$$;

-- ============================================================================
-- CUSTOMER CREDIT NOTE DELETE (reverse stock + retainer + refund payment)
-- ============================================================================
create or replace function hb_customer_credit_note_delete(p_shop_id text, p_id text)
returns jsonb language plpgsql as $$
declare v_account_id text; v_amount numeric; v_refund numeric;
begin
  select cn."accountId", cn."invoiceAmount" into v_account_id, v_amount from "CustomerCreditNote" cn where cn.id=p_id and cn."shopId"=p_shop_id;
  if v_account_id is null then return jsonb_build_object('ok',false,'code','not_found'); end if;

  -- Reverse stock: items that were added back must now be removed
  perform hb_item_stock_reduce(p_shop_id, d."itemName", d.batch, d.qty, coalesce(d."totalUnits",0))
  from "CustomerCreditNoteDetail" d where d."noteId"=p_id and d."shopId"=p_shop_id;

  -- Reverse retainer
  select coalesce(p.amount, 0) into v_refund from "Payment" p where p."shopId" = p_shop_id and p."receiptNo" = 'CN:' || p_id limit 1;
  if v_refund is null then v_refund := 0; end if;
  update "Account" set "retainerAvailable" = round(greatest("retainerAvailable" - (v_amount - v_refund), 0), 2) where id = v_account_id and "shopId" = p_shop_id;

  -- Delete refund payment
  delete from "Payment" where "shopId" = p_shop_id and "receiptNo" = 'CN:' || p_id;

  delete from "CustomerCreditNote" where id=p_id and "shopId"=p_shop_id;
  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true);
end;
$$;

-- ============================================================================
-- DISTRIBUTOR CREDIT NOTE SAVE (returning items to distributor → stock DOWN)
-- ============================================================================
create or replace function hb_distributor_credit_note_save(
  p_shop_id text, p_id text, p_account_id text, p_note_number text, p_note_date timestamp, p_memo text, p_lines jsonb,
  p_amount_paid numeric default 0,
  p_receipt_no text default null,
  p_user_id text default null
) returns jsonb language plpgsql as $$
declare
  v_id text := nullif(btrim(coalesce(p_id,'')),'');
  v_account_id text;
  v_number text := nullif(btrim(coalesce(p_note_number,'')),'');
  v_total numeric := 0; v_vat numeric := 0; v_discount numeric := 0; v_amount numeric := 0;
  v_line jsonb; v_qty numeric; v_rate numeric; v_line_vat numeric; v_line_discount numeric; v_line_amount numeric;
  v_units integer;
  v_is_edit boolean := false;
  v_amount_paid numeric := round(greatest(coalesce(p_amount_paid,0),0),2);
  v_cash_received numeric := 0;
  v_to_credit numeric := 0;
  v_payment_id text;
  v_old_amount numeric; v_old_received numeric;
  -- delta stock
  v_old_qty numeric; v_old_units integer;
  v_delta_qty numeric; v_delta_units integer;
  v_match_id integer;
  v_rem record;
begin
  select a.id into v_account_id from "Account" a where a.id=nullif(btrim(coalesce(p_account_id,'')),'') and a."shopId"=p_shop_id and not a."isCustomer" for update;
  if v_account_id is null then return jsonb_build_object('ok',false,'code','account_required'); end if;
  if v_number is null then return jsonb_build_object('ok',false,'code','number_required'); end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines)=0 then return jsonb_build_object('ok',false,'code','no_items'); end if;
  if exists(select 1 from "DistributorCreditNote" n where n."shopId"=p_shop_id and n."creditNoteNumber"=v_number and (v_id is null or n.id <> v_id)) then
    return jsonb_build_object('ok',false,'code','duplicate_number');
  end if;

  -- Calculate totals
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

  v_cash_received := round(least(v_amount_paid, v_amount), 2);
  v_to_credit := round(v_amount - v_cash_received, 2);

  if v_id is null then
    -- CREATE
    insert into "DistributorCreditNote"(id,"shopId","creditNoteNumber","accountId","totalAmount","discountAmount","vatAmount","billAmount",balance,paid,"noteDate",memo,"updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_number,v_account_id,round(v_total,2),round(v_discount,2),round(v_vat,2),v_amount,0,true,coalesce(p_note_date,now()),nullif(btrim(coalesce(p_memo,'')),''),now())
    returning id into v_id;
  else
    -- EDIT
    v_is_edit := true;
    if not exists(select 1 from "DistributorCreditNote" where id=v_id and "shopId"=p_shop_id) then return jsonb_build_object('ok',false,'code','not_found'); end if;

    -- Reverse old credit: old_credit = old_amount - old_received
    select cn."billAmount" into v_old_amount from "DistributorCreditNote" cn where cn.id = v_id;
    select coalesce(p.amount, 0) into v_old_received from "BillPayment" p where p."shopId" = p_shop_id and p."receiptNo" = 'DCN:' || v_id limit 1;
    if v_old_received is null then v_old_received := 0; end if;
    update "Account" set "creditAvailable" = round(greatest("creditAvailable" - (v_old_amount - v_old_received), 0), 2) where id = v_account_id and "shopId" = p_shop_id;
    -- Delete old received payment
    delete from "BillPayment" where "shopId" = p_shop_id and "receiptNo" = 'DCN:' || v_id;

    -- Snapshot old lines for delta stock
    create temp table _old_dcn_lines (
      rid serial primary key, item_key text, batch text, qty numeric, units integer, matched boolean default false
    ) on commit drop;
    insert into _old_dcn_lines (item_key, batch, qty, units)
    select lower(btrim(coalesce(d."itemName",''))), nullif(btrim(coalesce(d.batch,'')), ''), coalesce(d.qty, 0), coalesce(d."totalUnits", 0)
    from "DistributorCreditNoteDetail" d where d."noteId" = v_id and d."shopId" = p_shop_id;

    delete from "DistributorCreditNoteDetail" where "noteId"=v_id and "shopId"=p_shop_id;
    update "DistributorCreditNote" set "creditNoteNumber"=v_number,"accountId"=v_account_id,"totalAmount"=round(v_total,2),"discountAmount"=round(v_discount,2),"vatAmount"=round(v_vat,2),"billAmount"=v_amount,balance=0,paid=true,"noteDate"=coalesce(p_note_date,now()),memo=nullif(btrim(coalesce(p_memo,'')),''),"updatedAt"=now()
    where id=v_id and "shopId"=p_shop_id;
  end if;

  -- Insert lines + stock (returning to distributor = REDUCE stock)
  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_qty := coalesce((v_line->>'qty')::numeric,0);
    v_rate := coalesce((v_line->>'rate')::numeric, coalesce((v_line->>'mrp')::numeric,0));
    v_units := coalesce(nullif(btrim(coalesce(v_line->>'totalUnits','')),'')::integer, 0);
    v_line_amount := round(v_qty * v_rate, 2);
    v_line_vat := round(v_line_amount * coalesce((v_line->>'vat')::numeric,0) / 100, 2);
    v_line_discount := round((v_line_amount + v_line_vat) * coalesce((v_line->>'discount')::numeric,0) / 100, 2);

    insert into "DistributorCreditNoteDetail"(id,"shopId","noteId","itemName",pack,qty,"totalUnits",batch,mrp,"expDate",rate,discount,vat,amount,free)
    values (gen_random_uuid()::text,p_shop_id,v_id,nullif(btrim(coalesce(v_line->>'itemName','')),''),nullif(btrim(coalesce(v_line->>'pack','')),''),v_qty,nullif(v_units,0),nullif(btrim(coalesce(v_line->>'batch','')),''),nullif((v_line->>'mrp')::numeric,0),nullif(v_line->>'expDate','')::timestamp,nullif((v_line->>'rate')::numeric,0),nullif((v_line->>'discount')::numeric,0),nullif((v_line->>'vat')::numeric,0),round(v_line_amount + v_line_vat - v_line_discount,2),nullif((v_line->>'free')::int,0));

    if v_is_edit then
      select o.rid, o.qty, o.units into v_match_id, v_old_qty, v_old_units
      from _old_dcn_lines o
      where o.item_key = lower(btrim(coalesce(v_line->>'itemName','')))
        and ((o.batch is null and nullif(btrim(coalesce(v_line->>'batch','')),'') is null) or o.batch = nullif(btrim(coalesce(v_line->>'batch','')),''))
        and not o.matched
      order by o.rid limit 1;
      if found then
        update _old_dcn_lines set matched = true where rid = v_match_id;
        v_delta_qty := v_qty - v_old_qty;
        v_delta_units := v_units - v_old_units;
        if v_delta_qty > 0 then
          perform hb_item_stock_reduce(p_shop_id, v_line->>'itemName', v_line->>'batch', v_delta_qty, greatest(v_delta_units, 0));
        elsif v_delta_qty < 0 then
          perform hb_item_stock_upsert(p_shop_id, v_line->>'itemName', v_line->>'pack', v_line->>'batch', abs(v_delta_qty), greatest(-v_delta_units, 0), nullif(v_line->>'mrp','')::numeric, nullif(v_line->>'expDate','')::timestamp);
        end if;
      else
        perform hb_item_stock_reduce(p_shop_id, v_line->>'itemName', v_line->>'batch', v_qty, v_units);
      end if;
    else
      perform hb_item_stock_reduce(p_shop_id, v_line->>'itemName', v_line->>'batch', v_qty, v_units);
    end if;
  end loop;

  -- Restore stock for old lines removed during edit
  if v_is_edit then
    for v_rem in select o.item_key, o.batch, o.qty, o.units from _old_dcn_lines o where not o.matched loop
      perform hb_item_stock_upsert(p_shop_id, v_rem.item_key, null, v_rem.batch, v_rem.qty, v_rem.units, null, null);
    end loop;
  end if;

  -- Cash received from distributor
  if v_cash_received > 0 then
    v_payment_id := gen_random_uuid()::text;
    insert into "BillPayment"(id,"shopId","payeeId",amount,"payMethod",credit,"creditAmount","creditSource","creditOriginal","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_payment_id,p_shop_id,v_account_id,v_cash_received,1,false,0,'CREDIT_NOTE_REFUND',0,p_user_id,
            nullif(btrim(coalesce(p_memo,'')),''),coalesce(p_note_date,now()),'DCN:'||v_id,now());
  end if;

  -- Remaining to credit
  if v_to_credit > 0 then
    update "Account" set "creditAvailable" = round("creditAvailable" + v_to_credit, 2), "updatedAt" = now()
    where id = v_account_id and "shopId" = p_shop_id;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true,'id',v_id,'credit_note_number',v_number,'amount',v_amount,'credit',v_to_credit);
end;
$$;

-- ============================================================================
-- DISTRIBUTOR CREDIT NOTE DELETE (reverse stock + credit + payment)
-- ============================================================================
create or replace function hb_distributor_credit_note_delete(p_shop_id text, p_id text)
returns jsonb language plpgsql as $$
declare v_account_id text; v_amount numeric; v_received numeric;
begin
  select cn."accountId", cn."billAmount" into v_account_id, v_amount from "DistributorCreditNote" cn where cn.id=p_id and cn."shopId"=p_shop_id;
  if v_account_id is null then return jsonb_build_object('ok',false,'code','not_found'); end if;

  -- Reverse stock: items that were removed must be added back
  perform hb_item_stock_upsert(p_shop_id, d."itemName", d.pack, d.batch, d.qty, coalesce(d."totalUnits",0), d.mrp, d."expDate")
  from "DistributorCreditNoteDetail" d where d."noteId"=p_id and d."shopId"=p_shop_id;

  -- Reverse credit
  select coalesce(p.amount, 0) into v_received from "BillPayment" p where p."shopId" = p_shop_id and p."receiptNo" = 'DCN:' || p_id limit 1;
  if v_received is null then v_received := 0; end if;
  update "Account" set "creditAvailable" = round(greatest("creditAvailable" - (v_amount - v_received), 0), 2) where id = v_account_id and "shopId" = p_shop_id;

  -- Delete received payment
  delete from "BillPayment" where "shopId" = p_shop_id and "receiptNo" = 'DCN:' || p_id;

  delete from "DistributorCreditNote" where id=p_id and "shopId"=p_shop_id;
  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true);
end;
$$;
