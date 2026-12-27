-- Fix: hb_payment_save was labelling every allocated payment as OVERPAYMENT
-- even when unused = 0 (no actual overpayment). The condition should be
-- v_unused > 0, not v_allocated > 0.

-- Also fix existing mis-labelled rows: if retainerAmount/creditAmount = 0
-- but creditSource = 'OVERPAYMENT', flip to 'PAYMENT'.
UPDATE "Payment"
SET "creditSource" = 'PAYMENT'
WHERE "creditSource" = 'OVERPAYMENT'
  AND coalesce("retainerAmount", 0) = 0
  AND retainer = false;

UPDATE "BillPayment"
SET "creditSource" = 'PAYMENT'
WHERE "creditSource" = 'OVERPAYMENT'
  AND coalesce("creditAmount", 0) = 0
  AND credit = false;

-- Recreate hb_payment_save with the fix.
drop function if exists hb_payment_save(text,text,text,numeric,integer,timestamp,text,text,jsonb,text,text);
create or replace function hb_payment_save(
  p_shop_id      text,
  p_kind         text,
  p_account_id   text,
  p_amount       numeric,
  p_pay_method   integer,
  p_payment_date timestamp,
  p_memo         text,
  p_receipt_no   text,
  p_allocations  jsonb,
  p_source       text default 'PAYMENT',
  p_user_id      text default null
)
returns jsonb
language plpgsql
as $$
declare
  v_kind        text := coalesce(p_kind, 'customer');
  v_source      text := upper(coalesce(p_source, 'PAYMENT'));
  v_id          text;
  v_account_id  text;
  v_amount      numeric := round(coalesce(p_amount, 0), 2);
  v_date        timestamp := coalesce(p_payment_date, now());
  v_method      integer := coalesce(p_pay_method, 1);
  v_allocated   numeric := 0;
  v_unused      numeric := 0;
  v_line        jsonb;
  v_doc_id      text;
  v_line_amount numeric;
  v_doc_balance numeric;
  v_doc_number  text;
begin
  if v_kind not in ('customer', 'distributor') then return jsonb_build_object('ok', false, 'code', 'bad_type'); end if;
  if v_amount <= 0 then return jsonb_build_object('ok', false, 'code', 'amount_required'); end if;
  if v_method in (2, 3) then return jsonb_build_object('ok', false, 'code', 'bad_method'); end if;
  if v_source not in ('PAYMENT', 'OVERPAYMENT', 'CREDIT_NOTE', 'OPENING') then return jsonb_build_object('ok', false, 'code', 'bad_source'); end if;

  if v_kind = 'customer' then
    select a.id into v_account_id from "Account" a
    where a.id = nullif(btrim(coalesce(p_account_id, '')), '') and a."shopId" = p_shop_id and a."isCustomer" for update;
  else
    select a.id into v_account_id from "Account" a
    where a.id = nullif(btrim(coalesce(p_account_id, '')), '') and a."shopId" = p_shop_id and not a."isCustomer" for update;
  end if;
  if v_account_id is null then return jsonb_build_object('ok', false, 'code', 'account_required'); end if;

  if p_allocations is not null and jsonb_typeof(p_allocations) <> 'array' then return jsonb_build_object('ok', false, 'code', 'bad_document'); end if;

  for v_line in select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb)) loop
    v_doc_id := nullif(btrim(coalesce(v_line ->> 'docId', '')), '');
    v_line_amount := round(coalesce(nullif(v_line ->> 'amount', '')::numeric, 0), 2);
    if v_doc_id is null or v_line_amount <= 0 then return jsonb_build_object('ok', false, 'code', 'bad_document'); end if;

    if v_kind = 'customer' then
      select i.balance, i."invoiceNumber"::text into v_doc_balance, v_doc_number
      from "Invoice" i
      where i.id = v_doc_id and i."shopId" = p_shop_id and i."accountId" = v_account_id and i."invoiceNumber" > 0;
    else
      select b.balance, b."billNumber" into v_doc_balance, v_doc_number
      from "Bill" b
      where b.id = v_doc_id and b."shopId" = p_shop_id and b."accountId" = v_account_id and b."billNumber" <> b."accountId";
    end if;

    if v_doc_number is null then return jsonb_build_object('ok', false, 'code', 'bad_document'); end if;
    if v_line_amount > coalesce(v_doc_balance, 0) + 0.005 then return jsonb_build_object('ok', false, 'code', 'over_allocated'); end if;
    v_allocated := v_allocated + v_line_amount;
  end loop;

  v_allocated := round(v_allocated, 2);
  if v_allocated > v_amount + 0.005 then return jsonb_build_object('ok', false, 'code', 'over_allocated'); end if;
  v_unused := round(v_amount - v_allocated, 2);

  v_id := gen_random_uuid()::text;
  if v_kind = 'customer' then
    insert into "Payment"(id,"shopId","payeeId",amount,"payMethod",retainer,"retainerAmount","creditSource","creditOriginal","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_id,p_shop_id,v_account_id,v_amount,v_method,v_unused > 0,v_unused,
            case when v_unused > 0 then 'OVERPAYMENT' else v_source end, v_unused, p_user_id,
            nullif(btrim(coalesce(p_memo,'')),''),v_date,nullif(btrim(coalesce(p_receipt_no,'')),''),now());

    for v_line in select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb)) loop
      v_doc_id := v_line ->> 'docId';
      v_line_amount := round((v_line ->> 'amount')::numeric, 2);
      select i."invoiceNumber"::text into v_doc_number from "Invoice" i where i.id = v_doc_id and i."shopId" = p_shop_id;
      insert into "PaymentDetail"(id,"shopId","paymentId","invoiceId","invoiceNumber","amountPaid","invoiceBalance","createdBy")
      values (gen_random_uuid()::text,p_shop_id,v_id,v_doc_id,v_doc_number::integer,v_line_amount,0,p_user_id);
    end loop;
    for v_line in select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb)) loop
      v_doc_id := v_line ->> 'docId';
      perform hb_invoice_recalc(p_shop_id, v_doc_id);
      select i.balance into v_doc_balance from "Invoice" i where i.id=v_doc_id and i."shopId"=p_shop_id;
      update "PaymentDetail" set "invoiceBalance"=v_doc_balance where "paymentId"=v_id and "invoiceId"=v_doc_id and "shopId"=p_shop_id;
    end loop;
    if v_unused > 0 then
      update "Account" set "retainerAvailable" = round("retainerAvailable" + v_unused, 2), "updatedAt" = now()
      where id = v_account_id and "shopId" = p_shop_id;
    end if;
  else
    insert into "BillPayment"(id,"shopId","payeeId",amount,"payMethod",credit,"creditAmount","creditSource","creditOriginal","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_id,p_shop_id,v_account_id,v_amount,v_method,v_unused > 0,v_unused,
            case when v_unused > 0 then 'OVERPAYMENT' else v_source end, v_unused, p_user_id,
            nullif(btrim(coalesce(p_memo,'')),''),v_date,nullif(btrim(coalesce(p_receipt_no,'')),''),now());

    for v_line in select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb)) loop
      v_doc_id := v_line ->> 'docId';
      v_line_amount := round((v_line ->> 'amount')::numeric, 2);
      select b."billNumber" into v_doc_number from "Bill" b where b.id = v_doc_id and b."shopId" = p_shop_id;
      insert into "BillPaymentDetail"(id,"shopId","billPaymentId","billId","billNumber","amountPaid","billBalance","createdBy")
      values (gen_random_uuid()::text,p_shop_id,v_id,v_doc_id,v_doc_number,v_line_amount,0,p_user_id);
    end loop;
    for v_line in select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb)) loop
      v_doc_id := v_line ->> 'docId';
      perform hb_bill_recalc(p_shop_id, v_doc_id);
      select b.balance into v_doc_balance from "Bill" b where b.id=v_doc_id and b."shopId"=p_shop_id;
      update "BillPaymentDetail" set "billBalance"=v_doc_balance where "billPaymentId"=v_id and "billId"=v_doc_id and "shopId"=p_shop_id;
    end loop;
    if v_unused > 0 then
      update "Account" set "creditAvailable" = round("creditAvailable" + v_unused, 2), "updatedAt" = now()
      where id = v_account_id and "shopId" = p_shop_id;
    end if;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok', true, 'id', v_id, 'kind', v_kind, 'amount', v_amount, 'allocated', v_allocated, 'unused', v_unused, 'source', case when v_unused > 0 then 'OVERPAYMENT' else v_source end);
end;
$$;
