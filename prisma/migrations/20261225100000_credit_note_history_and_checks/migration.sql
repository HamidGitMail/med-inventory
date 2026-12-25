-- Credit note: item history, stock checks, credit visibility, delete guards.

-- ============================================================================
-- 1. hb_item_history: add credit note + reconciliation rows, optional batch filter
-- ============================================================================
drop function if exists hb_item_history(text, text);
create or replace function hb_item_history(p_shop_id text, p_item_name text, p_batch text default null)
returns table(
  move_date timestamp, move_type text, reference text, party text,
  qty numeric, units integer, batch text, amount numeric
) language sql stable as $$
  select s.* from (
    -- Purchases
    select b."billDate", 'Purchase'::text, b."billNumber"::text,
           coalesce(nullif(b.client, ''), concat_ws(' ', a."firstName", a."lastName"))::text,
           bd.qty, bd."totalUnits", bd.batch, bd.amount
    from "BillDetail" bd
    join "Bill" b on b.id = bd."billId" and b."shopId" = bd."shopId"
    left join "Account" a on a.id = b."accountId"
    where bd."shopId" = p_shop_id
      and lower(bd."itemName") = lower(p_item_name)
      and b."billType" <> 3
      and (p_batch is null or bd.batch = p_batch)

    union all

    -- Sales
    select i."invoiceDate", 'Sale'::text, i."invoiceNumber"::text,
           coalesce(nullif(i.client, ''), concat_ws(' ', a."firstName", a."lastName"))::text,
           -1 * id.qty, -1 * id."totalUnits", id.batch, id.amount
    from "InvoiceDetail" id
    join "Invoice" i on i.id = id."invoiceId" and i."shopId" = id."shopId"
    left join "Account" a on a.id = i."accountId"
    where id."shopId" = p_shop_id
      and lower(id."itemName") = lower(p_item_name)
      and i."invoiceType" <> 3
      and (p_batch is null or id.batch = p_batch)

    union all

    -- Distributor credit note (returned to distributor = stock OUT)
    select cn."noteDate", 'Credit Note (Distributor)'::text, cn."creditNoteNumber"::text,
           concat_ws(' ', a."firstName", a."lastName")::text,
           -1 * d.qty, -1 * coalesce(d."totalUnits",0), d.batch, d.amount
    from "DistributorCreditNoteDetail" d
    join "DistributorCreditNote" cn on cn.id = d."noteId" and cn."shopId" = d."shopId"
    left join "Account" a on a.id = cn."accountId"
    where d."shopId" = p_shop_id
      and lower(d."itemName") = lower(p_item_name)
      and (p_batch is null or d.batch = p_batch)

    union all

    -- Customer credit note (customer returned = stock IN)
    select cn."noteDate", 'Credit Note (Customer)'::text, cn."creditNoteNumber"::text,
           concat_ws(' ', a."firstName", a."lastName")::text,
           d.qty, coalesce(d."totalUnits",0), d.batch, d.amount
    from "CustomerCreditNoteDetail" d
    join "CustomerCreditNote" cn on cn.id = d."noteId" and cn."shopId" = d."shopId"
    left join "Account" a on a.id = cn."accountId"
    where d."shopId" = p_shop_id
      and lower(d."itemName") = lower(p_item_name)
      and (p_batch is null or d.batch = p_batch)

    union all

    -- Reconciliation
    select r."createdAt", 'Reconciliation'::text, ''::text, ''::text,
           case when r."isUp" then coalesce(r.qty,0) else -1 * coalesce(r.qty,0) end,
           null::integer, r.batch, coalesce(r.amount,0)
    from "StoreReconciliation" r
    where r."shopId" = p_shop_id
      and lower(r."itemName") = lower(p_item_name)
      and (p_batch is null or r.batch = p_batch)
  ) s
  order by 1, 2;
$$;

-- ============================================================================
-- 2. hb_item_stock_check: check stock before reducing (returns true if ok)
-- ============================================================================
create or replace function hb_item_stock_check(p_shop_id text, p_item_name text, p_batch text, p_qty numeric)
returns boolean language plpgsql stable as $$
declare
  v_item_id text;
  v_batch text := nullif(btrim(coalesce(p_batch,'')), '');
  v_available numeric;
begin
  select i.id into v_item_id
  from "Item" i
  where i."shopId" = p_shop_id and lower(i.name) = lower(btrim(coalesce(p_item_name,'')));
  if v_item_id is null then return false; end if;

  select coalesce(s.qty, 0) into v_available
  from "ItemStock" s
  where s."shopId" = p_shop_id
    and s."itemId" = v_item_id
    and ((s.batch is null and v_batch is null) or s.batch = v_batch)
  order by s."updatedAt" desc limit 1;

  return coalesce(v_available, 0) >= coalesce(p_qty, 0);
end;
$$;

-- ============================================================================
-- 3. Distributor CN save: add stock check + retainer Payment row for credit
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
  -- stock check
  v_stock_ok boolean;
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
    -- CREATE: check stock sufficiency for each line before proceeding
    for v_line in select value from jsonb_array_elements(p_lines) loop
      v_qty := coalesce((v_line->>'qty')::numeric,0);
      v_stock_ok := hb_item_stock_check(p_shop_id, v_line->>'itemName', v_line->>'batch', v_qty);
      if not v_stock_ok then
        return jsonb_build_object('ok',false,'code','insufficient_stock',
          'item', coalesce(v_line->>'itemName',''), 'batch', coalesce(v_line->>'batch',''));
      end if;
    end loop;

    insert into "DistributorCreditNote"(id,"shopId","creditNoteNumber","accountId","totalAmount","discountAmount","vatAmount","billAmount",balance,paid,"noteDate",memo,"createdBy","updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_number,v_account_id,round(v_total,2),round(v_discount,2),round(v_vat,2),v_amount,0,true,coalesce(p_note_date,now()),nullif(btrim(coalesce(p_memo,'')),''),p_user_id,now())
    returning id into v_id;
  else
    -- EDIT
    v_is_edit := true;
    if not exists(select 1 from "DistributorCreditNote" where id=v_id and "shopId"=p_shop_id) then return jsonb_build_object('ok',false,'code','not_found'); end if;

    -- Reverse old credit: DCN-CR row is the credit portion; legacy had no DCN-CR row
    select coalesce(p.amount, 0) into v_old_amount from "BillPayment" p where p."shopId" = p_shop_id and p."receiptNo" = 'DCN-CR:' || v_id limit 1;
    if v_old_amount is null then
      -- Legacy: credit = billAmount - cash refund
      select cn."billAmount" into v_old_amount from "DistributorCreditNote" cn where cn.id = v_id;
      select coalesce(p.amount, 0) into v_old_received from "BillPayment" p where p."shopId" = p_shop_id and p."receiptNo" = 'DCN:' || v_id limit 1;
      if v_old_received is null then v_old_received := 0; end if;
      v_old_amount := greatest(v_old_amount - v_old_received, 0);
    end if;
    if v_old_amount > 0 then
      update "Account" set "creditAvailable" = round(greatest("creditAvailable" - v_old_amount, 0), 2) where id = v_account_id and "shopId" = p_shop_id;
    end if;
    -- Delete old payment rows for this CN
    delete from "BillPayment" where "shopId" = p_shop_id and "receiptNo" in ('DCN:' || v_id, 'DCN-CR:' || v_id);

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
          -- Reducing more stock — check sufficiency
          v_stock_ok := hb_item_stock_check(p_shop_id, v_line->>'itemName', v_line->>'batch', v_delta_qty);
          if not v_stock_ok then
            return jsonb_build_object('ok',false,'code','insufficient_stock',
              'item', coalesce(v_line->>'itemName',''), 'batch', coalesce(v_line->>'batch',''));
          end if;
          perform hb_item_stock_reduce(p_shop_id, v_line->>'itemName', v_line->>'batch', v_delta_qty, greatest(v_delta_units, 0));
        elsif v_delta_qty < 0 then
          perform hb_item_stock_upsert(p_shop_id, v_line->>'itemName', v_line->>'pack', v_line->>'batch', abs(v_delta_qty), greatest(-v_delta_units, 0), nullif(v_line->>'mrp','')::numeric, nullif(v_line->>'expDate','')::timestamp);
        end if;
      else
        -- New line on edit — check stock
        v_stock_ok := hb_item_stock_check(p_shop_id, v_line->>'itemName', v_line->>'batch', v_qty);
        if not v_stock_ok then
          return jsonb_build_object('ok',false,'code','insufficient_stock',
            'item', coalesce(v_line->>'itemName',''), 'batch', coalesce(v_line->>'batch',''));
        end if;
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

  -- Credit portion → visible BillPayment row + Account.creditAvailable
  if v_to_credit > 0 then
    insert into "BillPayment"(id,"shopId","payeeId",amount,"payMethod",credit,"creditAmount","creditSource","creditOriginal","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_account_id,v_to_credit,0,true,v_to_credit,'CREDIT_NOTE',v_to_credit,p_user_id,
            'Credit from CN ' || v_number,coalesce(p_note_date,now()),'DCN-CR:'||v_id,now());
    update "Account" set "creditAvailable" = round("creditAvailable" + v_to_credit, 2), "updatedAt" = now()
    where id = v_account_id and "shopId" = p_shop_id;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true,'id',v_id,'credit_note_number',v_number,'amount',v_amount,'credit',v_to_credit);
end;
$$;

-- ============================================================================
-- 4. Distributor CN delete: stock restore + credit guard
-- ============================================================================
create or replace function hb_distributor_credit_note_delete(p_shop_id text, p_id text)
returns jsonb language plpgsql as $$
declare v_account_id text; v_amount numeric; v_credit_given numeric; v_credit_available numeric;
begin
  select cn."accountId", cn."billAmount" into v_account_id, v_amount from "DistributorCreditNote" cn where cn.id=p_id and cn."shopId"=p_shop_id;
  if v_account_id is null then return jsonb_build_object('ok',false,'code','not_found'); end if;

  -- Check if credit has been consumed
  select coalesce(sum(p.amount),0) into v_credit_given from "BillPayment" p where p."shopId"=p_shop_id and p."receiptNo" in ('DCN:'||p_id, 'DCN-CR:'||p_id);
  v_credit_given := v_amount - v_credit_given; -- portion that went to creditAvailable (may be 0 if fully received as cash)
  -- Actually: credit portion is in DCN-CR row
  select coalesce(p.amount,0) into v_credit_given from "BillPayment" p where p."shopId"=p_shop_id and p."receiptNo"='DCN-CR:'||p_id limit 1;
  if v_credit_given is null then v_credit_given := 0; end if;
  if v_credit_given > 0 then
    select coalesce(a."creditAvailable",0) into v_credit_available from "Account" a where a.id=v_account_id and a."shopId"=p_shop_id;
    if v_credit_available < v_credit_given then
      return jsonb_build_object('ok',false,'code','credit_used');
    end if;
    update "Account" set "creditAvailable" = round("creditAvailable" - v_credit_given, 2) where id = v_account_id and "shopId" = p_shop_id;
  end if;

  -- Reverse stock: items that were removed must be added back
  perform hb_item_stock_upsert(p_shop_id, d."itemName", d.pack, d.batch, d.qty, coalesce(d."totalUnits",0), d.mrp, d."expDate")
  from "DistributorCreditNoteDetail" d where d."noteId"=p_id and d."shopId"=p_shop_id;

  -- Delete payment rows
  delete from "BillPayment" where "shopId" = p_shop_id and "receiptNo" in ('DCN:' || p_id, 'DCN-CR:' || p_id);

  delete from "DistributorCreditNote" where id=p_id and "shopId"=p_shop_id;
  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true);
end;
$$;

-- ============================================================================
-- 5. Customer CN save: retainer Payment row for visibility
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
    insert into "CustomerCreditNote"(id,"shopId","creditNoteNumber","accountId","totalAmount","discountAmount","vatAmount","invoiceAmount",balance,paid,"noteDate",client,memo,"createdBy","updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_number,v_account_id,round(v_total,2),round(v_discount,2),round(v_vat,2),v_amount,0,true,coalesce(p_note_date,now()),nullif(btrim(coalesce(p_client,'')),''),nullif(btrim(coalesce(p_memo,'')),''),p_user_id,now())
    returning id into v_id;
  else
    -- EDIT
    v_is_edit := true;
    if not exists(select 1 from "CustomerCreditNote" where id=v_id and "shopId"=p_shop_id) then return jsonb_build_object('ok',false,'code','not_found'); end if;

    -- Reverse old retainer
    select coalesce(p.amount, 0) into v_old_refund from "Payment" p where p."shopId" = p_shop_id and p."receiptNo" = 'CN:' || v_id limit 1;
    if v_old_refund is null then v_old_refund := 0; end if;
    -- Reverse old retainer Payment row amount
    select coalesce(p.amount, 0) into v_old_amount from "Payment" p where p."shopId" = p_shop_id and p."receiptNo" = 'CN-RET:' || v_id limit 1;
    if v_old_amount is null then
      -- Legacy: retainer went directly to account without a Payment row
      select cn."invoiceAmount" into v_old_amount from "CustomerCreditNote" cn where cn.id = v_id;
      v_old_amount := greatest(v_old_amount - v_old_refund, 0);
    end if;
    update "Account" set "retainerAvailable" = round(greatest("retainerAvailable" - v_old_amount, 0), 2) where id = v_account_id and "shopId" = p_shop_id;
    -- Delete old payment rows
    delete from "Payment" where "shopId" = p_shop_id and "receiptNo" in ('CN:' || v_id, 'CN-RET:' || v_id);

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

  -- Retainer portion → visible Payment row + Account.retainerAvailable
  if v_to_retainer > 0 then
    insert into "Payment"(id,"shopId","payeeId",amount,"payMethod",retainer,"retainerAmount","creditSource","creditOriginal","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_account_id,v_to_retainer,0,true,v_to_retainer,'CREDIT_NOTE',v_to_retainer,p_user_id,
            'Credit from CN #' || v_number,coalesce(p_note_date,now()),'CN-RET:'||v_id,now());
    update "Account" set "retainerAvailable" = round("retainerAvailable" + v_to_retainer, 2), "updatedAt" = now()
    where id = v_account_id and "shopId" = p_shop_id;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true,'id',v_id,'credit_note_number',v_number,'amount',v_amount,'retainer',v_to_retainer);
end;
$$;

-- ============================================================================
-- 6. Customer CN delete: stock check + retainer guard
-- ============================================================================
create or replace function hb_customer_credit_note_delete(p_shop_id text, p_id text)
returns jsonb language plpgsql as $$
declare v_account_id text; v_amount numeric; v_retainer_given numeric; v_retainer_available numeric;
  v_line record; v_stock_ok boolean;
begin
  select cn."accountId", cn."invoiceAmount" into v_account_id, v_amount from "CustomerCreditNote" cn where cn.id=p_id and cn."shopId"=p_shop_id;
  if v_account_id is null then return jsonb_build_object('ok',false,'code','not_found'); end if;

  -- Check stock sufficiency for reversal (items were added, now we remove them)
  for v_line in
    select d."itemName", d.batch, d.qty, coalesce(d."totalUnits",0) as units
    from "CustomerCreditNoteDetail" d where d."noteId"=p_id and d."shopId"=p_shop_id
  loop
    v_stock_ok := hb_item_stock_check(p_shop_id, v_line."itemName", v_line.batch, v_line.qty);
    if not v_stock_ok then
      return jsonb_build_object('ok',false,'code','insufficient_stock');
    end if;
  end loop;

  -- Check if retainer has been consumed
  select coalesce(p.amount,0) into v_retainer_given from "Payment" p where p."shopId"=p_shop_id and p."receiptNo"='CN-RET:'||p_id limit 1;
  if v_retainer_given is null then
    -- Legacy path: retainer went straight to account
    select coalesce(p.amount, 0) into v_retainer_given from "Payment" p where p."shopId" = p_shop_id and p."receiptNo" = 'CN:' || p_id limit 1;
    if v_retainer_given is null then v_retainer_given := 0; end if;
    v_retainer_given := greatest(v_amount - v_retainer_given, 0);
  end if;
  if v_retainer_given > 0 then
    select coalesce(a."retainerAvailable",0) into v_retainer_available from "Account" a where a.id=v_account_id and a."shopId"=p_shop_id;
    if v_retainer_available < v_retainer_given then
      return jsonb_build_object('ok',false,'code','credit_used');
    end if;
    update "Account" set "retainerAvailable" = round("retainerAvailable" - v_retainer_given, 2) where id = v_account_id and "shopId" = p_shop_id;
  end if;

  -- Reverse stock: items that were added back must now be removed
  perform hb_item_stock_reduce(p_shop_id, d."itemName", d.batch, d.qty, coalesce(d."totalUnits",0))
  from "CustomerCreditNoteDetail" d where d."noteId"=p_id and d."shopId"=p_shop_id;

  -- Delete payment rows
  delete from "Payment" where "shopId" = p_shop_id and "receiptNo" in ('CN:' || p_id, 'CN-RET:' || p_id);

  delete from "CustomerCreditNote" where id=p_id and "shopId"=p_shop_id;
  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true);
end;
$$;

-- ============================================================================
-- 7. Update creditSource constraint to allow CREDIT_NOTE
-- ============================================================================
do $$ begin
  alter table "Payment" drop constraint if exists "Payment_creditSource_chk";
  alter table "Payment" add constraint "Payment_creditSource_chk"
    check ("creditSource" in ('PAYMENT','OVERPAYMENT','CREDIT_NOTE','CREDIT_NOTE_REFUND','OPENING'));
exception when others then null;
end $$;
do $$ begin
  alter table "BillPayment" drop constraint if exists "BillPayment_creditSource_chk";
  alter table "BillPayment" add constraint "BillPayment_creditSource_chk"
    check ("creditSource" in ('PAYMENT','OVERPAYMENT','CREDIT_NOTE','CREDIT_NOTE_REFUND','OPENING'));
exception when others then null;
end $$;
