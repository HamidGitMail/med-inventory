-- Fix: remove the lot-total check from APPLY/REFUND in both retainer and credit
-- SPs. creditAvailable / retainerAvailable on Account is the authoritative guard.
-- The lot-total check rejects transactions when credit comes from opening balance
-- or other non-lot sources (the balance is real but no BillPayment/Payment lot
-- row exists for it).

-- ---- hb_retainer_save (customer) ----
create or replace function hb_retainer_save(
  p_shop_id text, p_account_id text, p_kind text, p_amount numeric,
  p_date timestamp, p_memo text, p_receipt text, p_allocations jsonb,
  p_source text default 'PAYMENT', p_lot_id text default null,
  p_method integer default 1, p_user_id text default null
)
returns jsonb
language plpgsql
as $$
declare
  v_kind text := upper(coalesce(p_kind,''));
  v_source text := upper(coalesce(p_source,'PAYMENT'));
  v_account_id text;
  v_amount numeric := round(coalesce(p_amount,0),2);
  v_available numeric := 0;
  v_alloc numeric := 0;
  v_unused numeric := 0;
  v_id text;
  v_line jsonb;
  v_doc_id text; v_line_amount numeric; v_balance numeric; v_number text;
  v_lot record; v_take numeric; v_lot_total numeric := 0;
  v_orig record; v_det record; v_reversed numeric := 0; v_rev_line numeric := 0; v_rev_left numeric;
  v_method integer := coalesce(p_method, 1);
  v_memo text := nullif(btrim(coalesce(p_memo,'')),'');
  v_receipt text := nullif(btrim(coalesce(p_receipt,'')),'');
begin
  if v_kind not in ('RECEIVE','APPLY','REFUND','REVERSE_APPLY','REVERSE_REFUND') then return jsonb_build_object('ok',false,'code','bad_type'); end if;
  if v_kind = 'RECEIVE' and v_source not in ('PAYMENT','OVERPAYMENT','CREDIT_NOTE','OPENING') then return jsonb_build_object('ok',false,'code','bad_source'); end if;
  if v_kind in ('REFUND','REVERSE_REFUND') and v_method not in (1,4,5,6,7) then return jsonb_build_object('ok',false,'code','bad_method'); end if;
  if v_amount <= 0 then return jsonb_build_object('ok',false,'code','amount_required'); end if;

  select a.id, a."retainerAvailable" into v_account_id, v_available
  from "Account" a
  where a.id = nullif(btrim(coalesce(p_account_id,'')),'') and a."shopId"=p_shop_id and a."isCustomer"
  for update;
  if v_account_id is null then return jsonb_build_object('ok',false,'code','account_required'); end if;
  v_available := coalesce(v_available,0);

  if p_allocations is not null and jsonb_typeof(p_allocations) <> 'array' then return jsonb_build_object('ok',false,'code','bad_document'); end if;

  for v_line in select value from jsonb_array_elements(coalesce(p_allocations,'[]'::jsonb)) loop
    v_doc_id := nullif(btrim(coalesce(v_line->>'docId','')),'');
    v_line_amount := round(coalesce(nullif(v_line->>'amount','')::numeric,0),2);
    if v_doc_id is null or v_line_amount <= 0 then return jsonb_build_object('ok',false,'code','bad_document'); end if;
    select i.balance, i."invoiceNumber"::text into v_balance, v_number from "Invoice" i
    where i.id=v_doc_id and i."shopId"=p_shop_id and i."accountId"=v_account_id and i."invoiceNumber" > 0;
    if v_number is null then return jsonb_build_object('ok',false,'code','bad_document'); end if;
    if v_line_amount > v_balance + 0.005 then return jsonb_build_object('ok',false,'code','over_allocated'); end if;
    v_alloc := v_alloc + v_line_amount;
  end loop;
  v_alloc := round(v_alloc,2);

  if v_kind in ('RECEIVE','REVERSE_APPLY','REVERSE_REFUND') then
    if v_alloc > 0 then return jsonb_build_object('ok',false,'code','bad_document'); end if;
  end if;

  if v_kind in ('APPLY','REFUND') then
    if v_amount > v_available + 0.005 then return jsonb_build_object('ok',false,'code','insufficient_credit'); end if;
  end if;

  if v_kind = 'RECEIVE' then
    if v_alloc > v_amount + 0.005 then return jsonb_build_object('ok',false,'code','over_allocated'); end if;
    v_unused := round(v_amount - v_alloc, 2);
    v_id := gen_random_uuid()::text;
    insert into "Payment"(id,"shopId","payeeId",amount,"payMethod",retainer,"retainerAmount","creditSource","creditOriginal","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_id,p_shop_id,v_account_id,v_amount,1,v_unused > 0,v_unused,v_source,v_unused,p_user_id,
            v_memo,coalesce(p_date, now()),v_receipt,now());
  elsif v_kind = 'APPLY' then
    if v_alloc <= 0 then return jsonb_build_object('ok',false,'code','allocation_required'); end if;
    if v_alloc > v_amount + 0.005 then return jsonb_build_object('ok',false,'code','over_allocated'); end if;
    v_amount := v_alloc; v_unused := 0;
    v_id := gen_random_uuid()::text;
    insert into "Payment"(id,"shopId","payeeId",amount,"payMethod",retainer,"retainerAmount","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_id,p_shop_id,v_account_id,v_amount,2,false,0,p_user_id,v_memo,coalesce(p_date, now()),v_receipt,now());

    for v_line in select value from jsonb_array_elements(p_allocations) loop
      v_doc_id := v_line->>'docId';
      v_line_amount := round((v_line->>'amount')::numeric,2);
      select i."invoiceNumber"::text into v_number from "Invoice" i where i.id=v_doc_id and i."shopId"=p_shop_id;
      insert into "PaymentDetail"(id,"shopId","paymentId","invoiceId","invoiceNumber","amountPaid","invoiceBalance","createdBy")
      values (gen_random_uuid()::text,p_shop_id,v_id,v_doc_id,v_number::integer,v_line_amount,0,p_user_id);
    end loop;
    for v_line in select value from jsonb_array_elements(p_allocations) loop
      v_doc_id := v_line->>'docId';
      perform hb_invoice_recalc(p_shop_id, v_doc_id);
      select i.balance into v_balance from "Invoice" i where i.id=v_doc_id and i."shopId"=p_shop_id;
      update "PaymentDetail" set "invoiceBalance"=v_balance where "paymentId"=v_id and "invoiceId"=v_doc_id and "shopId"=p_shop_id;
    end loop;

    v_rev_left := v_amount;
    for v_lot in
      select p.id from "Payment" p
      where p."shopId"=p_shop_id and p."payeeId"=v_account_id
        and p."payMethod" not in (2,3) and coalesce(p."creditOriginal",0) > 0
        and (p_lot_id is null or p.id = p_lot_id)
        and round(coalesce(p."creditOriginal",0) - coalesce(p."creditApplied",0) - coalesce(p."creditRefunded",0),2) > 0
      order by p."paymentDate", p.id
      for update
    loop
      exit when v_rev_left <= 0.005;
      select greatest(round(coalesce(p."creditOriginal",0) - coalesce(p."creditApplied",0) - coalesce(p."creditRefunded",0),2),0)
        into v_take from "Payment" p where p.id = v_lot.id;
      v_take := round(least(v_rev_left, v_take), 2);
      if v_take <= 0 then continue; end if;
      update "Payment" set "creditApplied" = round("creditApplied" + v_take, 2) where id = v_lot.id;
      insert into "CreditConsumption"(id,"shopId","accountId","kind","lotId","targetId",amount,"createdBy")
      values (gen_random_uuid()::text,p_shop_id,v_account_id,'APPLY',v_lot.id,v_id,v_take,p_user_id);
      v_rev_left := round(v_rev_left - v_take, 2);
    end loop;
  elsif v_kind = 'REFUND' then
    v_unused := 0;
    v_id := gen_random_uuid()::text;
    insert into "Payment"(id,"shopId","payeeId",amount,"payMethod","refundMethod",retainer,"retainerAmount","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_id,p_shop_id,v_account_id,v_amount,3,v_method,false,0,p_user_id,v_memo,coalesce(p_date, now()),v_receipt,now());

    v_rev_left := v_amount;
    for v_lot in
      select p.id from "Payment" p
      where p."shopId"=p_shop_id and p."payeeId"=v_account_id
        and p."payMethod" not in (2,3) and coalesce(p."creditOriginal",0) > 0
        and (p_lot_id is null or p.id = p_lot_id)
        and round(coalesce(p."creditOriginal",0) - coalesce(p."creditApplied",0) - coalesce(p."creditRefunded",0),2) > 0
      order by p."paymentDate", p.id
      for update
    loop
      exit when v_rev_left <= 0.005;
      select greatest(round(coalesce(p."creditOriginal",0) - coalesce(p."creditApplied",0) - coalesce(p."creditRefunded",0),2),0)
        into v_take from "Payment" p where p.id = v_lot.id;
      v_take := round(least(v_rev_left, v_take), 2);
      if v_take <= 0 then continue; end if;
      update "Payment" set "creditRefunded" = round("creditRefunded" + v_take, 2) where id = v_lot.id;
      insert into "CreditConsumption"(id,"shopId","accountId","kind","lotId","targetId",amount,"createdBy")
      values (gen_random_uuid()::text,p_shop_id,v_account_id,'REFUND',v_lot.id,v_id,v_take,p_user_id);
      v_rev_left := round(v_rev_left - v_take, 2);
    end loop;
  elsif v_kind = 'REVERSE_APPLY' then
    select p.id, p."shopId", p."payeeId", p.amount into v_orig
    from "Payment" p
    where p.id = p_lot_id and p."shopId" = p_shop_id and p."payeeId" = v_account_id and p."payMethod" = 2;
    if v_orig.id is null then return jsonb_build_object('ok',false,'code','bad_document'); end if;
    v_amount := v_orig.amount;
    v_id := gen_random_uuid()::text;
    insert into "Payment"(id,"shopId","payeeId",amount,"payMethod",retainer,"retainerAmount","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_id,p_shop_id,v_account_id,v_amount,2,false,0,p_user_id,
            coalesce(v_memo,'Reverse apply ' || p_lot_id),coalesce(p_date, now()),v_receipt,now());
    for v_det in
      select d."invoiceId", d."amountPaid" from "PaymentDetail" d
      where d."paymentId" = p_lot_id and d."shopId" = p_shop_id
    loop
      insert into "PaymentDetail"(id,"shopId","paymentId","invoiceId","invoiceNumber","amountPaid","invoiceBalance","createdBy")
      select gen_random_uuid()::text,p_shop_id,v_id,v_det."invoiceId",d."invoiceNumber",-v_det."amountPaid",0,p_user_id
      from "PaymentDetail" d where d."paymentId"=p_lot_id and d."invoiceId"=v_det."invoiceId" and d."shopId"=p_shop_id limit 1;
      perform hb_invoice_recalc(p_shop_id, v_det."invoiceId");
    end loop;
    for v_det in select * from "CreditConsumption" c where c."targetId"=p_lot_id and c."shopId"=p_shop_id loop
      v_take := v_det.amount;
      if v_det."lotId" like 'opening:%' then
        null;
      else
        update "Payment" set "creditApplied" = round("creditApplied" - v_take, 2) where id = v_det."lotId" and "shopId"=p_shop_id;
      end if;
      insert into "CreditConsumption"(id,"shopId","accountId","kind","lotId","targetId",amount,"createdBy")
      values (gen_random_uuid()::text,p_shop_id,v_account_id,'APPLY',v_det."lotId",v_id,-v_take,p_user_id);
    end loop;
  elsif v_kind = 'REVERSE_REFUND' then
    select p.id, p."shopId", p."payeeId", p.amount into v_orig
    from "Payment" p
    where p.id = p_lot_id and p."shopId" = p_shop_id and p."payeeId" = v_account_id and p."payMethod" = 3;
    if v_orig.id is null then return jsonb_build_object('ok',false,'code','bad_document'); end if;
    v_amount := v_orig.amount;
    v_id := gen_random_uuid()::text;
    insert into "Payment"(id,"shopId","payeeId",amount,"payMethod",retainer,"retainerAmount","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_id,p_shop_id,v_account_id,v_amount,3,false,0,p_user_id,
            coalesce(v_memo,'Reverse refund ' || p_lot_id),coalesce(p_date, now()),v_receipt,now());
    for v_det in select * from "CreditConsumption" c where c."targetId"=p_lot_id and c."shopId"=p_shop_id loop
      v_take := v_det.amount;
      if v_det."lotId" like 'opening:%' then
        null;
      else
        update "Payment" set "creditRefunded" = round("creditRefunded" - v_take, 2) where id = v_det."lotId" and "shopId"=p_shop_id;
      end if;
      insert into "CreditConsumption"(id,"shopId","accountId","kind","lotId","targetId",amount,"createdBy")
      values (gen_random_uuid()::text,p_shop_id,v_account_id,'REFUND',v_det."lotId",v_id,-v_take,p_user_id);
    end loop;
  end if;

  if v_kind in ('APPLY','REFUND') then
    update "Account" set "retainerAvailable" = round("retainerAvailable" - v_amount,2), "updatedAt"=now() where id=v_account_id and "shopId"=p_shop_id;
  elsif v_kind in ('REVERSE_APPLY','REVERSE_REFUND') then
    update "Account" set "retainerAvailable" = round("retainerAvailable" + v_amount,2), "updatedAt"=now() where id=v_account_id and "shopId"=p_shop_id;
  elsif v_unused > 0 then
    update "Account" set "retainerAvailable" = round("retainerAvailable" + v_unused,2), "updatedAt"=now() where id=v_account_id and "shopId"=p_shop_id;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true,'id',v_id,'kind',v_kind,'amount',v_amount,'allocated',v_alloc,'unused',v_unused,'source',v_source);
end;
$$;


-- ---- hb_credit_save (distributor) ----
create or replace function hb_credit_save(
  p_shop_id text, p_account_id text, p_kind text, p_amount numeric,
  p_date timestamp, p_memo text, p_receipt text, p_allocations jsonb,
  p_source text default 'PAYMENT', p_lot_id text default null,
  p_method integer default 1, p_user_id text default null
)
returns jsonb
language plpgsql
as $$
declare
  v_kind text := upper(coalesce(p_kind,''));
  v_source text := upper(coalesce(p_source,'PAYMENT'));
  v_account_id text;
  v_amount numeric := round(coalesce(p_amount,0),2);
  v_available numeric := 0;
  v_alloc numeric := 0;
  v_unused numeric := 0;
  v_id text;
  v_line jsonb;
  v_doc_id text; v_line_amount numeric; v_balance numeric; v_number text;
  v_lot record; v_take numeric; v_lot_total numeric := 0;
  v_orig record; v_det record; v_reversed numeric := 0; v_rev_line numeric := 0; v_rev_left numeric;
  v_method integer := coalesce(p_method, 1);
  v_memo text := nullif(btrim(coalesce(p_memo,'')),'');
  v_receipt text := nullif(btrim(coalesce(p_receipt,'')),'');
begin
  if v_kind not in ('RECEIVE','APPLY','REFUND','REVERSE_APPLY','REVERSE_REFUND') then return jsonb_build_object('ok',false,'code','bad_type'); end if;
  if v_kind = 'RECEIVE' and v_source not in ('PAYMENT','OVERPAYMENT','CREDIT_NOTE','OPENING') then return jsonb_build_object('ok',false,'code','bad_source'); end if;
  if v_kind in ('REFUND','REVERSE_REFUND') and v_method not in (1,4,5,6,7) then return jsonb_build_object('ok',false,'code','bad_method'); end if;
  if v_amount <= 0 then return jsonb_build_object('ok',false,'code','amount_required'); end if;

  select a.id, a."creditAvailable" into v_account_id, v_available
  from "Account" a
  where a.id = nullif(btrim(coalesce(p_account_id,'')),'') and a."shopId"=p_shop_id and not a."isCustomer"
  for update;
  if v_account_id is null then return jsonb_build_object('ok',false,'code','account_required'); end if;
  v_available := coalesce(v_available,0);

  if p_allocations is not null and jsonb_typeof(p_allocations) <> 'array' then return jsonb_build_object('ok',false,'code','bad_document'); end if;

  for v_line in select value from jsonb_array_elements(coalesce(p_allocations,'[]'::jsonb)) loop
    v_doc_id := nullif(btrim(coalesce(v_line->>'docId','')),'');
    v_line_amount := round(coalesce(nullif(v_line->>'amount','')::numeric,0),2);
    if v_doc_id is null or v_line_amount <= 0 then return jsonb_build_object('ok',false,'code','bad_document'); end if;
    select b.balance, b."billNumber"::text into v_balance, v_number from "Bill" b
    where b.id=v_doc_id and b."shopId"=p_shop_id and b."accountId"=v_account_id and b."billNumber" <> b."accountId";
    if v_number is null then return jsonb_build_object('ok',false,'code','bad_document'); end if;
    if v_line_amount > v_balance + 0.005 then return jsonb_build_object('ok',false,'code','over_allocated'); end if;
    v_alloc := v_alloc + v_line_amount;
  end loop;
  v_alloc := round(v_alloc,2);

  if v_kind in ('RECEIVE','REVERSE_APPLY','REVERSE_REFUND') then
    if v_alloc > 0 then return jsonb_build_object('ok',false,'code','bad_document'); end if;
  end if;

  if v_kind in ('APPLY','REFUND') then
    if v_amount > v_available + 0.005 then return jsonb_build_object('ok',false,'code','insufficient_credit'); end if;
  end if;

  if v_kind = 'RECEIVE' then
    if v_alloc > v_amount + 0.005 then return jsonb_build_object('ok',false,'code','over_allocated'); end if;
    v_unused := round(v_amount - v_alloc, 2);
    v_id := gen_random_uuid()::text;
    insert into "BillPayment"(id,"shopId","payeeId",amount,"payMethod",credit,"creditAmount","creditSource","creditOriginal","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_id,p_shop_id,v_account_id,v_amount,1,v_unused > 0,v_unused,v_source,v_unused,p_user_id,
            v_memo,coalesce(p_date, now()),v_receipt,now());
  elsif v_kind = 'APPLY' then
    if v_alloc <= 0 then return jsonb_build_object('ok',false,'code','allocation_required'); end if;
    if v_alloc > v_amount + 0.005 then return jsonb_build_object('ok',false,'code','over_allocated'); end if;
    v_amount := v_alloc; v_unused := 0;
    v_id := gen_random_uuid()::text;
    insert into "BillPayment"(id,"shopId","payeeId",amount,"payMethod",credit,"creditAmount","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_id,p_shop_id,v_account_id,v_amount,2,false,0,p_user_id,v_memo,coalesce(p_date, now()),v_receipt,now());

    for v_line in select value from jsonb_array_elements(p_allocations) loop
      v_doc_id := v_line->>'docId';
      v_line_amount := round((v_line->>'amount')::numeric,2);
      select b."billNumber" into v_number from "Bill" b where b.id=v_doc_id and b."shopId"=p_shop_id;
      insert into "BillPaymentDetail"(id,"shopId","billPaymentId","billId","billNumber","amountPaid","billBalance","createdBy")
      values (gen_random_uuid()::text,p_shop_id,v_id,v_doc_id,v_number,v_line_amount,0,p_user_id);
    end loop;
    for v_line in select value from jsonb_array_elements(p_allocations) loop
      v_doc_id := v_line->>'docId';
      perform hb_bill_recalc(p_shop_id, v_doc_id);
      select b.balance into v_balance from "Bill" b where b.id=v_doc_id and b."shopId"=p_shop_id;
      update "BillPaymentDetail" set "billBalance"=v_balance where "billPaymentId"=v_id and "billId"=v_doc_id and "shopId"=p_shop_id;
    end loop;

    v_rev_left := v_amount;
    for v_lot in
      select p.id from "BillPayment" p
      where p."shopId"=p_shop_id and p."payeeId"=v_account_id
        and p."payMethod" not in (2,3) and coalesce(p."creditOriginal",0) > 0
        and (p_lot_id is null or p.id = p_lot_id)
        and round(coalesce(p."creditOriginal",0) - coalesce(p."creditApplied",0) - coalesce(p."creditRefunded",0),2) > 0
      order by p."paymentDate", p.id
      for update
    loop
      exit when v_rev_left <= 0.005;
      select greatest(round(coalesce(p."creditOriginal",0) - coalesce(p."creditApplied",0) - coalesce(p."creditRefunded",0),2),0)
        into v_take from "BillPayment" p where p.id = v_lot.id;
      v_take := round(least(v_rev_left, v_take), 2);
      if v_take <= 0 then continue; end if;
      update "BillPayment" set "creditApplied" = round("creditApplied" + v_take, 2) where id = v_lot.id;
      insert into "CreditConsumption"(id,"shopId","accountId","kind","lotId","targetId",amount,"createdBy")
      values (gen_random_uuid()::text,p_shop_id,v_account_id,'APPLY',v_lot.id,v_id,v_take,p_user_id);
      v_rev_left := round(v_rev_left - v_take, 2);
    end loop;
  elsif v_kind = 'REFUND' then
    v_unused := 0;
    v_id := gen_random_uuid()::text;
    insert into "BillPayment"(id,"shopId","payeeId",amount,"payMethod","refundMethod",credit,"creditAmount","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_id,p_shop_id,v_account_id,v_amount,3,v_method,false,0,p_user_id,v_memo,coalesce(p_date, now()),v_receipt,now());

    v_rev_left := v_amount;
    for v_lot in
      select p.id from "BillPayment" p
      where p."shopId"=p_shop_id and p."payeeId"=v_account_id
        and p."payMethod" not in (2,3) and coalesce(p."creditOriginal",0) > 0
        and (p_lot_id is null or p.id = p_lot_id)
        and round(coalesce(p."creditOriginal",0) - coalesce(p."creditApplied",0) - coalesce(p."creditRefunded",0),2) > 0
      order by p."paymentDate", p.id
      for update
    loop
      exit when v_rev_left <= 0.005;
      select greatest(round(coalesce(p."creditOriginal",0) - coalesce(p."creditApplied",0) - coalesce(p."creditRefunded",0),2),0)
        into v_take from "BillPayment" p where p.id = v_lot.id;
      v_take := round(least(v_rev_left, v_take), 2);
      if v_take <= 0 then continue; end if;
      update "BillPayment" set "creditRefunded" = round("creditRefunded" + v_take, 2) where id = v_lot.id;
      insert into "CreditConsumption"(id,"shopId","accountId","kind","lotId","targetId",amount,"createdBy")
      values (gen_random_uuid()::text,p_shop_id,v_account_id,'REFUND',v_lot.id,v_id,v_take,p_user_id);
      v_rev_left := round(v_rev_left - v_take, 2);
    end loop;
  elsif v_kind = 'REVERSE_APPLY' then
    select p.id, p."shopId", p."payeeId", p.amount into v_orig
    from "BillPayment" p
    where p.id = p_lot_id and p."shopId" = p_shop_id and p."payeeId" = v_account_id and p."payMethod" = 2;
    if v_orig.id is null then return jsonb_build_object('ok',false,'code','bad_document'); end if;
    v_amount := v_orig.amount;
    v_id := gen_random_uuid()::text;
    insert into "BillPayment"(id,"shopId","payeeId",amount,"payMethod",credit,"creditAmount","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_id,p_shop_id,v_account_id,v_amount,2,false,0,p_user_id,
            coalesce(v_memo,'Reverse apply ' || p_lot_id),coalesce(p_date, now()),v_receipt,now());
    for v_det in
      select d."billId", d."amountPaid" from "BillPaymentDetail" d
      where d."billPaymentId" = p_lot_id and d."shopId" = p_shop_id
    loop
      insert into "BillPaymentDetail"(id,"shopId","billPaymentId","billId","billNumber","amountPaid","billBalance","createdBy")
      select gen_random_uuid()::text,p_shop_id,v_id,v_det."billId",d."billNumber",-v_det."amountPaid",0,p_user_id
      from "BillPaymentDetail" d where d."billPaymentId"=p_lot_id and d."billId"=v_det."billId" and d."shopId"=p_shop_id limit 1;
      perform hb_bill_recalc(p_shop_id, v_det."billId");
    end loop;
    for v_det in select * from "CreditConsumption" c where c."targetId"=p_lot_id and c."shopId"=p_shop_id loop
      v_take := v_det.amount;
      if v_det."lotId" like 'opening:%' then
        null;
      else
        update "BillPayment" set "creditApplied" = round("creditApplied" - v_take, 2) where id = v_det."lotId" and "shopId"=p_shop_id;
      end if;
      insert into "CreditConsumption"(id,"shopId","accountId","kind","lotId","targetId",amount,"createdBy")
      values (gen_random_uuid()::text,p_shop_id,v_account_id,'APPLY',v_det."lotId",v_id,-v_take,p_user_id);
    end loop;
  elsif v_kind = 'REVERSE_REFUND' then
    select p.id, p."shopId", p."payeeId", p.amount into v_orig
    from "BillPayment" p
    where p.id = p_lot_id and p."shopId" = p_shop_id and p."payeeId" = v_account_id and p."payMethod" = 3;
    if v_orig.id is null then return jsonb_build_object('ok',false,'code','bad_document'); end if;
    v_amount := v_orig.amount;
    v_id := gen_random_uuid()::text;
    insert into "BillPayment"(id,"shopId","payeeId",amount,"payMethod","refundMethod",credit,"creditAmount","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_id,p_shop_id,v_account_id,v_amount,3,v_method,false,0,p_user_id,
            coalesce(v_memo,'Reverse refund ' || p_lot_id),coalesce(p_date, now()),v_receipt,now());
    for v_det in select * from "CreditConsumption" c where c."targetId"=p_lot_id and c."shopId"=p_shop_id loop
      v_take := v_det.amount;
      if v_det."lotId" like 'opening:%' then
        null;
      else
        update "BillPayment" set "creditRefunded" = round("creditRefunded" - v_take, 2) where id = v_det."lotId" and "shopId"=p_shop_id;
      end if;
      insert into "CreditConsumption"(id,"shopId","accountId","kind","lotId","targetId",amount,"createdBy")
      values (gen_random_uuid()::text,p_shop_id,v_account_id,'REFUND',v_det."lotId",v_id,-v_take,p_user_id);
    end loop;
  end if;

  if v_kind in ('APPLY','REFUND') then
    update "Account" set "creditAvailable" = round("creditAvailable" - v_amount,2), "updatedAt"=now() where id=v_account_id and "shopId"=p_shop_id;
  elsif v_kind in ('REVERSE_APPLY','REVERSE_REFUND') then
    update "Account" set "creditAvailable" = round("creditAvailable" + v_amount,2), "updatedAt"=now() where id=v_account_id and "shopId"=p_shop_id;
  elsif v_unused > 0 then
    update "Account" set "creditAvailable" = round("creditAvailable" + v_unused,2), "updatedAt"=now() where id=v_account_id and "shopId"=p_shop_id;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true,'id',v_id,'kind',v_kind,'amount',v_amount,'allocated',v_alloc,'unused',v_unused,'source',v_source);
end;
$$;
