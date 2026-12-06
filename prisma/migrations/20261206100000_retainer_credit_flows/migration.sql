-- Separate retainer (customer) and credit (distributor) transaction flows.
-- Each flow records a signed transaction:
--   RETAINER: RECEIVE/OPENING = credit (+), APPLY/REFUND = debit (-)
--   CREDIT:   RECEIVE/OPENING = credit (+), APPLY/REFUND = debit (-)
-- "Credit" to the balance means the available balance increases;
-- "debit" means it decreases (applied to a document or refunded out).

create or replace function hb_retainers_list(
  p_shop_id text, p_search text default '', p_from date default null, p_to date default null
)
returns table(
  id text, entry_date timestamp, account_id text, account_code text, account_name text,
  kind text, amount numeric, applied numeric, balance_effect numeric, method integer,
  memo text, reference text
) language sql stable as $$
  select
    p.id,
    p."paymentDate",
    a.id,
    a."code",
    coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
    case
      when p."payMethod" = 2 then 'APPLY'
      when p."payMethod" = 3 then 'REFUND'
      else 'RECEIVE'
    end,
    round(p.amount, 2),
    round(coalesce((select sum(d."amountPaid") from "PaymentDetail" d where d."paymentId" = p.id), 0), 2),
    round(
      coalesce(p."retainerAmount", 0)
      - case when p."payMethod" in (2, 3) then p.amount else 0 end
    , 2),
    p."payMethod",
    p.memo,
    coalesce(p."receiptNo", '')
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
  order by p."paymentDate" desc, p.id desc;
$$;

create or replace function hb_credits_list(
  p_shop_id text, p_search text default '', p_from date default null, p_to date default null
)
returns table(
  id text, entry_date timestamp, account_id text, account_code text, account_name text,
  kind text, amount numeric, applied numeric, balance_effect numeric, method integer,
  memo text, reference text
) language sql stable as $$
  select
    p.id,
    p."paymentDate",
    a.id,
    a."code",
    coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
    case
      when p."payMethod" = 2 then 'APPLY'
      when p."payMethod" = 3 then 'REFUND'
      else 'RECEIVE'
    end,
    round(p.amount, 2),
    round(coalesce((select sum(d."amountPaid") from "BillPaymentDetail" d where d."billPaymentId" = p.id), 0), 2),
    round(
      coalesce(p."creditAmount", 0)
      - case when p."payMethod" in (2, 3) then p.amount else 0 end
    , 2),
    p."payMethod",
    p.memo,
    coalesce(p."receiptNo", '')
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
  order by p."paymentDate" desc, p.id desc;
$$;

-- Save a retainer transaction directly (no mixed "normal payment" UI).
-- kind: RECEIVE (cash in -> creates retainer), APPLY (use retainer on invoices),
--       REFUND (retainer paid back to customer).
create or replace function hb_retainer_save(
  p_shop_id text, p_account_id text, p_kind text, p_amount numeric,
  p_date timestamp, p_memo text, p_receipt text, p_allocations jsonb
) returns jsonb language plpgsql as $$
declare
  v_kind text := upper(coalesce(p_kind,''));
  v_account_id text;
  v_amount numeric := round(coalesce(p_amount,0),2);
  v_available numeric := 0;
  v_alloc numeric := 0;
  v_unused numeric := 0;
  v_id text;
  v_line jsonb; v_doc_id text; v_line_amount numeric; v_balance numeric; v_number text;
begin
  if v_kind not in ('RECEIVE','APPLY','REFUND') then return jsonb_build_object('ok',false,'code','bad_type'); end if;
  if v_amount <= 0 then return jsonb_build_object('ok',false,'code','amount_required'); end if;
  select a.id, a."retainerAvailable" into v_account_id, v_available from "Account" a
  where a.id = nullif(btrim(coalesce(p_account_id,'')),'') and a."shopId"=p_shop_id and a."isCustomer";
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

  if v_kind = 'APPLY' then
    if v_alloc <= 0 then return jsonb_build_object('ok',false,'code','allocation_required'); end if;
    if v_alloc > v_amount + 0.005 then return jsonb_build_object('ok',false,'code','over_allocated'); end if;
    if v_alloc > v_available + 0.005 then return jsonb_build_object('ok',false,'code','insufficient_credit'); end if;
    v_amount := v_alloc; v_unused := 0;
  elsif v_kind = 'REFUND' then
    if v_alloc > 0 then return jsonb_build_object('ok',false,'code','bad_document'); end if;
    if v_amount > v_available + 0.005 then return jsonb_build_object('ok',false,'code','insufficient_credit'); end if;
    v_unused := 0;
  else
    if v_alloc > v_amount + 0.005 then return jsonb_build_object('ok',false,'code','over_allocated'); end if;
    v_unused := round(v_amount - v_alloc, 2);
  end if;

  v_id := gen_random_uuid()::text;
  insert into "Payment"(id,"shopId","payeeId",amount,"payMethod",retainer,"retainerAmount",memo,"paymentDate","receiptNo","updatedAt")
  values (
    v_id,p_shop_id,v_account_id,v_amount,
    case when v_kind='APPLY' then 2 when v_kind='REFUND' then 3 else 1 end,
    v_unused > 0, v_unused,
    nullif(btrim(coalesce(p_memo,'')),''),
    coalesce(p_date, now()),
    nullif(btrim(coalesce(p_receipt,'')),''),
    now()
  );

  for v_line in select value from jsonb_array_elements(coalesce(p_allocations,'[]'::jsonb)) loop
    v_doc_id := v_line->>'docId';
    v_line_amount := round((v_line->>'amount')::numeric,2);
    select i."invoiceNumber"::text into v_number from "Invoice" i where i.id=v_doc_id and i."shopId"=p_shop_id;
    insert into "PaymentDetail"(id,"shopId","paymentId","invoiceId","invoiceNumber","amountPaid","invoiceBalance")
    values (gen_random_uuid()::text,p_shop_id,v_id,v_doc_id,v_number::integer,v_line_amount,0);
  end loop;

  for v_line in select value from jsonb_array_elements(coalesce(p_allocations,'[]'::jsonb)) loop
    v_doc_id := v_line->>'docId';
    perform hb_invoice_recalc(p_shop_id, v_doc_id);
    select i.balance into v_balance from "Invoice" i where i.id=v_doc_id and i."shopId"=p_shop_id;
    update "PaymentDetail" set "invoiceBalance"=v_balance where "paymentId"=v_id and "invoiceId"=v_doc_id and "shopId"=p_shop_id;
  end loop;

  if v_kind = 'APPLY' then
    update "Account" set "retainerAvailable" = round("retainerAvailable" - v_amount,2), "updatedAt"=now() where id=v_account_id and "shopId"=p_shop_id;
  elsif v_kind = 'REFUND' then
    update "Account" set "retainerAvailable" = round("retainerAvailable" - v_amount,2), "updatedAt"=now() where id=v_account_id and "shopId"=p_shop_id;
  elsif v_unused > 0 then
    update "Account" set "retainerAvailable" = round("retainerAvailable" + v_unused,2), "updatedAt"=now() where id=v_account_id and "shopId"=p_shop_id;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true,'id',v_id,'kind',v_kind,'amount',v_amount,'allocated',v_alloc,'unused',v_unused);
end;
$$;

-- Distributor credit save (separate flow). RECEIVE = money received/kept as credit.
create or replace function hb_credit_save(
  p_shop_id text, p_account_id text, p_kind text, p_amount numeric,
  p_date timestamp, p_memo text, p_receipt text, p_allocations jsonb
) returns jsonb language plpgsql as $$
declare
  v_kind text := upper(coalesce(p_kind,''));
  v_account_id text;
  v_amount numeric := round(coalesce(p_amount,0),2);
  v_available numeric := 0;
  v_alloc numeric := 0;
  v_unused numeric := 0;
  v_id text;
  v_line jsonb; v_doc_id text; v_line_amount numeric; v_balance numeric; v_number text;
begin
  if v_kind not in ('RECEIVE','APPLY','REFUND') then return jsonb_build_object('ok',false,'code','bad_type'); end if;
  if v_amount <= 0 then return jsonb_build_object('ok',false,'code','amount_required'); end if;
  select a.id, a."creditAvailable" into v_account_id, v_available from "Account" a
  where a.id = nullif(btrim(coalesce(p_account_id,'')),'') and a."shopId"=p_shop_id and not a."isCustomer";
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

  if v_kind = 'APPLY' then
    if v_alloc <= 0 then return jsonb_build_object('ok',false,'code','allocation_required'); end if;
    if v_alloc > v_amount + 0.005 then return jsonb_build_object('ok',false,'code','over_allocated'); end if;
    if v_alloc > v_available + 0.005 then return jsonb_build_object('ok',false,'code','insufficient_credit'); end if;
    v_amount := v_alloc; v_unused := 0;
  elsif v_kind = 'REFUND' then
    if v_alloc > 0 then return jsonb_build_object('ok',false,'code','bad_document'); end if;
    if v_amount > v_available + 0.005 then return jsonb_build_object('ok',false,'code','insufficient_credit'); end if;
    v_unused := 0;
  else
    if v_alloc > v_amount + 0.005 then return jsonb_build_object('ok',false,'code','over_allocated'); end if;
    v_unused := round(v_amount - v_alloc, 2);
  end if;

  v_id := gen_random_uuid()::text;
  insert into "BillPayment"(id,"shopId","payeeId",amount,"payMethod",credit,"creditAmount",memo,"paymentDate","receiptNo","updatedAt")
  values (
    v_id,p_shop_id,v_account_id,v_amount,
    case when v_kind='APPLY' then 2 when v_kind='REFUND' then 3 else 1 end,
    v_unused > 0, v_unused,
    nullif(btrim(coalesce(p_memo,'')),''),
    coalesce(p_date, now()),
    nullif(btrim(coalesce(p_receipt,'')),''),
    now()
  );

  for v_line in select value from jsonb_array_elements(coalesce(p_allocations,'[]'::jsonb)) loop
    v_doc_id := v_line->>'docId';
    v_line_amount := round((v_line->>'amount')::numeric,2);
    select b."billNumber" into v_number from "Bill" b where b.id=v_doc_id and b."shopId"=p_shop_id;
    insert into "BillPaymentDetail"(id,"shopId","billPaymentId","billId","billNumber","amountPaid","billBalance")
    values (gen_random_uuid()::text,p_shop_id,v_id,v_doc_id,v_number,v_line_amount,0);
  end loop;
  for v_line in select value from jsonb_array_elements(coalesce(p_allocations,'[]'::jsonb)) loop
    v_doc_id := v_line->>'docId';
    perform hb_bill_recalc(p_shop_id, v_doc_id);
    select b.balance into v_balance from "Bill" b where b.id=v_doc_id and b."shopId"=p_shop_id;
    update "BillPaymentDetail" set "billBalance"=v_balance where "billPaymentId"=v_id and "billId"=v_doc_id and "shopId"=p_shop_id;
  end loop;

  if v_kind = 'APPLY' then
    update "Account" set "creditAvailable" = round("creditAvailable" - v_amount,2), "updatedAt"=now() where id=v_account_id and "shopId"=p_shop_id;
  elsif v_kind = 'REFUND' then
    update "Account" set "creditAvailable" = round("creditAvailable" - v_amount,2), "updatedAt"=now() where id=v_account_id and "shopId"=p_shop_id;
  elsif v_unused > 0 then
    update "Account" set "creditAvailable" = round("creditAvailable" + v_unused,2), "updatedAt"=now() where id=v_account_id and "shopId"=p_shop_id;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true,'id',v_id,'kind',v_kind,'amount',v_amount,'allocated',v_alloc,'unused',v_unused);
end;
$$;
