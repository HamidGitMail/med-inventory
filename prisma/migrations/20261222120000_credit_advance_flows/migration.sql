-- Retainer / credit advance, overpayment, source tracking, apply/refund/reversal,
-- concurrency-safe lot balances and correction of existing affected balances.
--
-- Model: a credit lot is a Payment (customer) or BillPayment (distributor) row with
-- payMethod not in (2,3) and a positive retainerAmount/creditAmount. Its remaining
-- value is creditOriginal - creditApplied - creditRefunded. Every consumption and
-- reversal is recorded in "CreditConsumption", and every application/refund/reversal
-- header is a Payment/BillPayment row with payMethod 2 (APPLY) or 3 (REFUND) and
-- negative amount for reversals so all existing reports stay arithmetically correct.

alter table "Payment"
  add column if not exists "creditSource" text not null default 'PAYMENT',
  add column if not exists "creditOriginal" numeric(18,2) not null default 0,
  add column if not exists "creditApplied" numeric(18,2) not null default 0,
  add column if not exists "creditRefunded" numeric(18,2) not null default 0,
  add column if not exists "reversalOfId" text,
  add column if not exists "refundMethod" integer,
  add column if not exists "createdBy" text;

alter table "BillPayment"
  add column if not exists "creditSource" text not null default 'PAYMENT',
  add column if not exists "creditOriginal" numeric(18,2) not null default 0,
  add column if not exists "creditApplied" numeric(18,2) not null default 0,
  add column if not exists "creditRefunded" numeric(18,2) not null default 0,
  add column if not exists "reversalOfId" text,
  add column if not exists "refundMethod" integer,
  add column if not exists "createdBy" text;

alter table "PaymentDetail"
  add column if not exists "createdAt" timestamp not null default now(),
  add column if not exists "createdBy" text,
  add column if not exists "isReversal" boolean not null default false;

alter table "BillPaymentDetail"
  add column if not exists "createdAt" timestamp not null default now(),
  add column if not exists "createdBy" text,
  add column if not exists "isReversal" boolean not null default false;

do $$ begin
  alter table "Payment" add constraint "Payment_creditSource_chk"
    check ("creditSource" in ('PAYMENT','OVERPAYMENT','CREDIT_NOTE','OPENING'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table "BillPayment" add constraint "BillPayment_creditSource_chk"
    check ("creditSource" in ('PAYMENT','OVERPAYMENT','CREDIT_NOTE','OPENING'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table "Payment" add constraint "Payment_credit_integrity_chk"
    check ("creditOriginal" >= 0 and "creditApplied" >= 0 and "creditRefunded" >= 0
           and "creditOriginal" - "creditApplied" - "creditRefunded" >= -0.005);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table "BillPayment" add constraint "BillPayment_credit_integrity_chk"
    check ("creditOriginal" >= 0 and "creditApplied" >= 0 and "creditRefunded" >= 0
           and "creditOriginal" - "creditApplied" - "creditRefunded" >= -0.005);
exception when duplicate_object then null; end $$;

create table if not exists "CreditConsumption" (
  id           text primary key,
  "shopId"     text not null references "Shop"(id) on delete cascade,
  "accountId"  text not null,
  "kind"       text not null check ("kind" in ('APPLY','REFUND')),
  "lotId"      text not null,
  "targetId"   text not null,
  amount       numeric(18,2) not null check (amount <> 0),
  "createdAt"  timestamp not null default now(),
  "createdBy"  text
);
create index if not exists "CreditConsumption_lot_idx" on "CreditConsumption"("shopId", "lotId");
create index if not exists "CreditConsumption_target_idx" on "CreditConsumption"("targetId");

create table if not exists "CreditBalanceCorrection" (
  id           text primary key,
  "shopId"     text not null,
  "accountId"  text not null,
  "accountCode" text,
  "kind"       text not null check ("kind" in ('RETAINER','CREDIT')),
  before       numeric(18,2) not null,
  after        numeric(18,2) not null,
  reason       text not null,
  "correctedAt" timestamp not null default now()
);

-- Backfill existing credit lots and consume existing APPLY/REFUND rows FIFO so
-- remaining = original - applied - refunded is exact for pre-existing data.
do $$
declare
  v_target record;
  v_lot record;
  v_left numeric;
  v_take numeric;
  v_is_customer boolean;
  v_lot_table text;
  v_target_table text;
  v_detail_table text;
  v_detail_fk text;
begin
  for v_is_customer in select true union all select false loop
    v_lot_table := case when v_is_customer then 'Payment' else 'BillPayment' end;
    v_target_table := v_lot_table;
    v_detail_table := case when v_is_customer then 'PaymentDetail' else 'BillPaymentDetail' end;
    v_detail_fk := case when v_is_customer then 'paymentId' else 'billPaymentId' end;

    execute format('update %I p set "creditOriginal" = round(coalesce(p.%I,0),2), "creditApplied"=0, "creditRefunded"=0 where p."payMethod" not in (2,3)',
      v_lot_table, case when v_is_customer then 'retainerAmount' else 'creditAmount' end);

    for v_target in
      execute format('select p.id, p."shopId", p."payeeId", p."payMethod", p.amount, p."paymentDate" from %I p where p."payMethod" in (2,3) order by p."paymentDate", p.id', v_target_table)
    loop
      v_left := round(abs(v_target.amount), 2);
      for v_lot in
        execute format('select p.id, round(coalesce(p."creditOriginal",0) - coalesce(p."creditApplied",0) - coalesce(p."creditRefunded",0),2) as remaining from %I p where p."shopId"=$1 and p."payeeId"=$2 and p."payMethod" not in (2,3) and coalesce(p."creditOriginal",0)>0 order by p."paymentDate", p.id for update', v_lot_table)
        using v_target."shopId", v_target."payeeId"
      loop
        exit when v_left <= 0.005;
        v_take := round(least(v_left, greatest(v_lot.remaining, 0)), 2);
        if v_take <= 0 then continue; end if;
        insert into "CreditConsumption"(id,"shopId","accountId","kind","lotId","targetId",amount)
        values (gen_random_uuid()::text, v_target."shopId", v_target."payeeId",
                case when v_target."payMethod"=2 then 'APPLY' else 'REFUND' end,
                v_lot.id, v_target.id, v_take);
        if v_target."payMethod" = 2 then
          execute format('update %I set "creditApplied" = round("creditApplied" + $1, 2) where id = $2', v_lot_table) using v_take, v_lot.id;
        else
          execute format('update %I set "creditRefunded" = round("creditRefunded" + $1, 2) where id = $2', v_lot_table) using v_take, v_lot.id;
        end if;
        v_left := round(v_left - v_take, 2);
      end loop;
    end loop;
  end loop;
end $$;

-- Correct existing affected balances and record every change in CreditBalanceCorrection.
do $$
declare
  v_row record;
  v_expected numeric;
  v_after numeric;
  v_kind text;
  v_before numeric;
  v_col text;
begin
  for v_row in select * from "Account" loop
    v_kind := case when v_row."isCustomer" then 'RETAINER' else 'CREDIT' end;
    v_col := case when v_row."isCustomer" then 'retainerAvailable' else 'creditAvailable' end;
    v_before := coalesce(case when v_row."isCustomer" then v_row."retainerAvailable" else v_row."creditAvailable" end, 0);

    if v_row."isCustomer" then
      select coalesce(round(
        v_row."openingBalance"
        - coalesce((select sum(c.amount) from "CreditConsumption" c where c."shopId"=v_row."shopId" and c."lotId"='opening:'||v_row.id),0)
        + coalesce((select sum(p."creditOriginal" - p."creditApplied" - p."creditRefunded")
                    from "Payment" p where p."shopId"=v_row."shopId" and p."payeeId"=v_row.id and p."payMethod" not in (2,3)),0)
      ,2),0) into v_expected;
    else
      select coalesce(round(
        v_row."openingBalance"
        - coalesce((select sum(c.amount) from "CreditConsumption" c where c."shopId"=v_row."shopId" and c."lotId"='opening:'||v_row.id),0)
        + coalesce((select sum(p."creditOriginal" - p."creditApplied" - p."creditRefunded")
                    from "BillPayment" p where p."shopId"=v_row."shopId" and p."payeeId"=v_row.id and p."payMethod" not in (2,3)),0)
      ,2),0) into v_expected;
    end if;

    v_after := greatest(v_expected, 0);
    if abs(v_before - v_after) > 0.005 then
      insert into "CreditBalanceCorrection"(id,"shopId","accountId","accountCode","kind",before,after,reason)
      values (gen_random_uuid()::text, v_row."shopId", v_row.id, v_row."code", v_kind, v_before, v_after,
              'Reconciled with credit lots and recorded applications/refunds during advance/credit migration');
      if v_row."isCustomer" then
        update "Account" set "retainerAvailable" = v_after, "updatedAt" = now() where id = v_row.id;
      else
        update "Account" set "creditAvailable" = v_after, "updatedAt" = now() where id = v_row.id;
      end if;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- hb_payment_save: allow an advance payment (no allocations) and overpayments.
-- Unused amount becomes a credit lot with an explicit source.
-- ---------------------------------------------------------------------------
drop function if exists hb_payment_save(text,text,text,numeric,integer,timestamp,text,text,jsonb);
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

  -- Serialize credit balance changes for this account.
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
  -- Any excess over the allocated document amounts becomes available retainer/credit.
  v_unused := round(v_amount - v_allocated, 2);

  v_id := gen_random_uuid()::text;
  if v_kind = 'customer' then
    insert into "Payment"(id,"shopId","payeeId",amount,"payMethod",retainer,"retainerAmount","creditSource","creditOriginal","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_id,p_shop_id,v_account_id,v_amount,v_method,v_unused > 0,v_unused,
            case when v_allocated > 0 then 'OVERPAYMENT' else v_source end, v_unused, p_user_id,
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
            case when v_allocated > 0 then 'OVERPAYMENT' else v_source end, v_unused, p_user_id,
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
  return jsonb_build_object('ok', true, 'id', v_id, 'kind', v_kind, 'amount', v_amount, 'allocated', v_allocated, 'unused', v_unused, 'source', case when v_allocated > 0 then 'OVERPAYMENT' else v_source end);
end;
$$;

-- ---------------------------------------------------------------------------
-- hb_retainer_save (customer) and hb_credit_save (distributor)
-- Kinds: RECEIVE, APPLY, REFUND, REVERSE_APPLY, REVERSE_REFUND
-- ---------------------------------------------------------------------------
drop function if exists hb_retainer_save(text,text,text,numeric,timestamp,text,text,jsonb);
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
  v_line jsonb; v_doc_id text; v_line_amount numeric; v_balance numeric; v_number text;
  v_lot record; v_take numeric; v_lot_total numeric := 0;
  v_orig record; v_det record; v_reversed numeric := 0; v_rev_line numeric := 0; v_rev_left numeric; v_rev_allocated numeric := 0;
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

  -- Open invoices belonging to the same shop/account/currency are the only valid targets.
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
    -- Sum of remaining values of eligible credit lots (serialized by the account lock).
    for v_lot in
      select p.id,
             greatest(round(coalesce(p."creditOriginal",0) - coalesce(p."creditApplied",0) - coalesce(p."creditRefunded",0),2),0) as remaining
      from "Payment" p
      where p."shopId"=p_shop_id and p."payeeId"=v_account_id
        and p."payMethod" not in (2,3) and coalesce(p."creditOriginal",0) > 0
        and (p_lot_id is null or p.id = p_lot_id)
      order by p."paymentDate", p.id
    loop
      v_lot_total := v_lot_total + v_lot.remaining;
    end loop;
    if v_amount > v_available + 0.005 then return jsonb_build_object('ok',false,'code','insufficient_credit'); end if;
    if v_amount > v_lot_total + 0.005 then return jsonb_build_object('ok',false,'code','insufficient_credit'); end if;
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
    insert into "Payment"(id,"shopId","payeeId",amount,"payMethod","refundMethod","retainer","retainerAmount","createdBy",memo,"paymentDate","receiptNo","updatedAt")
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
  else
    -- REVERSE_APPLY or REVERSE_REFUND: p_lot_id is the original APPLY/REFUND row id.
    if p_lot_id is null or btrim(p_lot_id) = '' then return jsonb_build_object('ok',false,'code','target_required'); end if;
    select * into v_orig from "Payment" p
    where p.id = p_lot_id and p."shopId"=p_shop_id and p."payeeId"=v_account_id
      and p."payMethod" = case when v_kind='REVERSE_APPLY' then 2 else 3 end
      and p."reversalOfId" is null;
    if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;
    select coalesce(-sum(p.amount),0) into v_reversed from "Payment" p where p."reversalOfId" = v_orig.id;
    if v_amount > round(v_orig.amount - v_reversed, 2) + 0.005 then return jsonb_build_object('ok',false,'code','over_reversed'); end if;

    v_id := gen_random_uuid()::text;
    insert into "Payment"(id,"shopId","payeeId",amount,"payMethod","refundMethod","reversalOfId","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_id,p_shop_id,v_account_id,-v_amount,
            case when v_kind='REVERSE_APPLY' then 2 else 3 end,
            case when v_kind='REVERSE_REFUND' then v_method else null end,
            v_orig.id, p_user_id,
            coalesce(v_memo, 'Reversal of ' || lower(replace(v_kind,'REVERSE_',''))),
            coalesce(p_date, now()), v_receipt, now());

    if v_kind = 'REVERSE_APPLY' then
      v_rev_left := v_amount;
      for v_det in select * from "PaymentDetail" where "paymentId" = v_orig.id and "shopId" = p_shop_id loop
        v_rev_line := round(v_det."amountPaid" * v_amount / v_orig.amount, 2);
        if v_rev_line > v_rev_left then v_rev_line := v_rev_left; end if;
        v_rev_left := round(v_rev_left - v_rev_line, 2);
        if v_rev_line <= 0 then continue; end if;
        insert into "PaymentDetail"(id,"shopId","paymentId","invoiceId","invoiceNumber","amountPaid","invoiceBalance","isReversal","createdBy")
        values (gen_random_uuid()::text,p_shop_id,v_id,v_det."invoiceId",v_det."invoiceNumber",-v_rev_line,0,true,p_user_id);
        perform hb_invoice_recalc(p_shop_id, v_det."invoiceId");
        select i.balance into v_balance from "Invoice" i where i.id=v_det."invoiceId" and i."shopId"=p_shop_id;
        update "PaymentDetail" set "invoiceBalance"=v_balance where "paymentId"=v_id and "invoiceId"=v_det."invoiceId" and "shopId"=p_shop_id;
      end loop;
      if v_rev_left > 0.005 then
        return jsonb_build_object('ok',false,'code','bad_document');
      end if;
    end if;

    -- Return consumed amounts to their exact original lots (including OPENING).
    for v_det in
      select c."lotId", sum(c.amount) as consumed
      from "CreditConsumption" c
      where c."targetId" = v_orig.id and c."shopId" = p_shop_id
      group by c."lotId"
    loop
      v_take := round(v_det.consumed * v_amount / v_orig.amount, 2);
      if v_take <= 0 then continue; end if;
      if v_det."lotId" like 'opening:%' then
        null;
      else
        if v_kind = 'REVERSE_APPLY' then
          update "Payment" set "creditApplied" = round("creditApplied" - v_take, 2) where id = v_det."lotId" and "shopId"=p_shop_id;
        else
          update "Payment" set "creditRefunded" = round("creditRefunded" - v_take, 2) where id = v_det."lotId" and "shopId"=p_shop_id;
        end if;
      end if;
      insert into "CreditConsumption"(id,"shopId","accountId","kind","lotId","targetId",amount,"createdBy")
      values (gen_random_uuid()::text,p_shop_id,v_account_id,
              case when v_kind='REVERSE_APPLY' then 'APPLY' else 'REFUND' end,
              v_det."lotId", v_id, -v_take, p_user_id);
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

drop function if exists hb_credit_save(text,text,text,numeric,timestamp,text,text,jsonb);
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
  v_line jsonb; v_doc_id text; v_line_amount numeric; v_balance numeric; v_number text;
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
    for v_lot in
      select p.id,
             greatest(round(coalesce(p."creditOriginal",0) - coalesce(p."creditApplied",0) - coalesce(p."creditRefunded",0),2),0) as remaining
      from "BillPayment" p
      where p."shopId"=p_shop_id and p."payeeId"=v_account_id
        and p."payMethod" not in (2,3) and coalesce(p."creditOriginal",0) > 0
        and (p_lot_id is null or p.id = p_lot_id)
      order by p."paymentDate", p.id
    loop
      v_lot_total := v_lot_total + v_lot.remaining;
    end loop;
    if v_amount > v_available + 0.005 then return jsonb_build_object('ok',false,'code','insufficient_credit'); end if;
    if v_amount > v_lot_total + 0.005 then return jsonb_build_object('ok',false,'code','insufficient_credit'); end if;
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
  else
    if p_lot_id is null or btrim(p_lot_id) = '' then return jsonb_build_object('ok',false,'code','target_required'); end if;
    select * into v_orig from "BillPayment" p
    where p.id = p_lot_id and p."shopId"=p_shop_id and p."payeeId"=v_account_id
      and p."payMethod" = case when v_kind='REVERSE_APPLY' then 2 else 3 end
      and p."reversalOfId" is null;
    if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;
    select coalesce(-sum(p.amount),0) into v_reversed from "BillPayment" p where p."reversalOfId" = v_orig.id;
    if v_amount > round(v_orig.amount - v_reversed, 2) + 0.005 then return jsonb_build_object('ok',false,'code','over_reversed'); end if;

    v_id := gen_random_uuid()::text;
    insert into "BillPayment"(id,"shopId","payeeId",amount,"payMethod","refundMethod","reversalOfId","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_id,p_shop_id,v_account_id,-v_amount,
            case when v_kind='REVERSE_APPLY' then 2 else 3 end,
            case when v_kind='REVERSE_REFUND' then v_method else null end,
            v_orig.id, p_user_id,
            coalesce(v_memo, 'Reversal of ' || lower(replace(v_kind,'REVERSE_',''))),
            coalesce(p_date, now()), v_receipt, now());

    if v_kind = 'REVERSE_APPLY' then
      v_rev_left := v_amount;
      for v_det in select * from "BillPaymentDetail" where "billPaymentId" = v_orig.id and "shopId" = p_shop_id loop
        v_rev_line := round(v_det."amountPaid" * v_amount / v_orig.amount, 2);
        if v_rev_line > v_rev_left then v_rev_line := v_rev_left; end if;
        v_rev_left := round(v_rev_left - v_rev_line, 2);
        if v_rev_line <= 0 then continue; end if;
        insert into "BillPaymentDetail"(id,"shopId","billPaymentId","billId","billNumber","amountPaid","billBalance","isReversal","createdBy")
        values (gen_random_uuid()::text,p_shop_id,v_id,v_det."billId",v_det."billNumber",-v_rev_line,0,true,p_user_id);
        perform hb_bill_recalc(p_shop_id, v_det."billId");
        select b.balance into v_balance from "Bill" b where b.id=v_det."billId" and b."shopId"=p_shop_id;
        update "BillPaymentDetail" set "billBalance"=v_balance where "billPaymentId"=v_id and "billId"=v_det."billId" and "shopId"=p_shop_id;
      end loop;
      if v_rev_left > 0.005 then return jsonb_build_object('ok',false,'code','bad_document'); end if;
    end if;

    for v_det in
      select c."lotId", sum(c.amount) as consumed
      from "CreditConsumption" c
      where c."targetId" = v_orig.id and c."shopId" = p_shop_id
      group by c."lotId"
    loop
      v_take := round(v_det.consumed * v_amount / v_orig.amount, 2);
      if v_take <= 0 then continue; end if;
      if v_det."lotId" like 'opening:%' then
        null;
      else
        if v_kind = 'REVERSE_APPLY' then
          update "BillPayment" set "creditApplied" = round("creditApplied" - v_take, 2) where id = v_det."lotId" and "shopId"=p_shop_id;
        else
          update "BillPayment" set "creditRefunded" = round("creditRefunded" - v_take, 2) where id = v_det."lotId" and "shopId"=p_shop_id;
        end if;
      end if;
      insert into "CreditConsumption"(id,"shopId","accountId","kind","lotId","targetId",amount,"createdBy")
      values (gen_random_uuid()::text,p_shop_id,v_account_id,
              case when v_kind='REVERSE_APPLY' then 'APPLY' else 'REFUND' end,
              v_det."lotId", v_id, -v_take, p_user_id);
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

-- ---------------------------------------------------------------------------
-- Credit lot listing (with source, original, applied, refunded, remaining)
-- ---------------------------------------------------------------------------
drop function if exists hb_credit_lots(text,text,text);
create or replace function hb_credit_lots(p_shop_id text, p_kind text default 'customer', p_account_id text default null)
returns table(lot_id text, entry_date timestamp, source text, original numeric, applied numeric, refunded numeric, remaining numeric, reference text, memo text)
language sql stable as $$
  select s.lot_id, s.entry_date, s.source, s.original, s.applied, s.refunded,
         round(greatest(s.original - s.applied - s.refunded, 0), 2) as remaining,
         s.reference, s.memo
  from (
    select 'opening:' || a.id as lot_id, a."createdAt" as entry_date, 'OPENING'::text as source,
           round(coalesce(a."openingBalance",0),2) as original,
           round(coalesce((select sum(c.amount) from "CreditConsumption" c where c."shopId"=p_shop_id and c."lotId"='opening:'||a.id and c."kind"='APPLY'),0),2) as applied,
           round(coalesce((select sum(c.amount) from "CreditConsumption" c where c."shopId"=p_shop_id and c."lotId"='opening:'||a.id and c."kind"='REFUND'),0),2) as refunded,
           coalesce(a."code",'') as reference, 'Opening balance'::text as memo
    from "Account" a
    where a."shopId"=p_shop_id and (p_account_id is null or a.id = p_account_id)
      and (p_kind='customer' and a."isCustomer" or p_kind='distributor' and not a."isCustomer")
      and coalesce(a."openingBalance",0) > 0

    union all

    select p.id, p."paymentDate", p."creditSource",
           round(coalesce(p."creditOriginal",0),2),
           round(coalesce(p."creditApplied",0),2),
           round(coalesce(p."creditRefunded",0),2),
           coalesce(p."receiptNo",''), coalesce(p.memo,'')
    from "Payment" p
    where p_kind='customer' and p."shopId"=p_shop_id
      and (p_account_id is null or p."payeeId"=p_account_id)
      and p."payMethod" not in (2,3) and coalesce(p."creditOriginal",0) > 0

    union all

    select p.id, p."paymentDate", p."creditSource",
           round(coalesce(p."creditOriginal",0),2),
           round(coalesce(p."creditApplied",0),2),
           round(coalesce(p."creditRefunded",0),2),
           coalesce(p."receiptNo",''), coalesce(p.memo,'')
    from "BillPayment" p
    where p_kind='distributor' and p."shopId"=p_shop_id
      and (p_account_id is null or p."payeeId"=p_account_id)
      and p."payMethod" not in (2,3) and coalesce(p."creditOriginal",0) > 0
  ) s
  order by s.entry_date desc, s.lot_id;
$$;

-- ---------------------------------------------------------------------------
-- List views: expose source, remaining and reversal links.
-- ---------------------------------------------------------------------------
drop function if exists hb_retainers_list(text,text,date,date);
create or replace function hb_retainers_list(p_shop_id text, p_search text default '', p_from date default null, p_to date default null)
returns table(id text, entry_date timestamp, account_id text, account_code text, account_name text, kind text, amount numeric, applied numeric, balance_effect numeric, method integer, memo text, reference text, source text, remaining numeric, reversal_of text, created_by text)
language sql stable as $$
  select s.* from (
    select
      p.id, p."paymentDate", a.id, a."code",
      coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
      case when p."payMethod" = 2 then 'APPLY' when p."payMethod" = 3 then 'REFUND'
           when p."reversalOfId" is not null and p.amount < 0 then 'REVERSE_' || case when p."payMethod" = 2 then 'APPLY' else 'REFUND' end
           else 'RECEIVE' end,
      round(p.amount, 2),
      round(coalesce((select sum(d."amountPaid") from "PaymentDetail" d where d."paymentId" = p.id), 0), 2),
      round(coalesce(p."retainerAmount",0) - case when p."payMethod" in (2,3) then p.amount else 0 end, 2),
      p."payMethod", p.memo, coalesce(p."receiptNo", ''),
      p."creditSource",
      round(greatest(coalesce(p."creditOriginal",0) - coalesce(p."creditApplied",0) - coalesce(p."creditRefunded",0),0),2),
      p."reversalOfId", p."createdBy"
    from "Payment" p
    join "Account" a on a.id = p."payeeId" and a."shopId" = p."shopId"
    where p."shopId" = p_shop_id
      and (coalesce(p."retainerAmount",0) > 0 or p."payMethod" in (2,3) or p."reversalOfId" is not null or coalesce(p."creditOriginal",0) > 0)
      and (p_from is null or p."paymentDate"::date >= p_from) and (p_to is null or p."paymentDate"::date <= p_to)
      and (coalesce(p_search,'') = '' or coalesce(p."receiptNo",'') ilike '%'||p_search||'%' or coalesce(p.memo,'') ilike '%'||p_search||'%'
           or a."code" ilike '%'||p_search||'%' or coalesce(a."firstName",'') ilike '%'||p_search||'%'
           or coalesce(a."lastName",'') ilike '%'||p_search||'%' or coalesce(a."parent",'') ilike '%'||p_search||'%')

    union all

    select 'opening:'||a.id, a."createdAt", a.id, a."code",
      coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
      'OPENING', round(a."openingBalance",2), 0::numeric, round(a."openingBalance",2),
      null::integer, 'Opening balance', 'Opening balance', 'OPENING'::text,
      round(greatest(coalesce(a."openingBalance",0)
        - coalesce((select sum(c.amount) from "CreditConsumption" c where c."shopId"=p_shop_id and c."lotId"='opening:'||a.id),0),0),2),
      null::text, null::text
    from "Account" a
    where a."shopId"=p_shop_id and a."isCustomer" and coalesce(a."openingBalance",0) > 0
      and (p_from is null or a."createdAt"::date >= p_from) and (p_to is null or a."createdAt"::date <= p_to)
      and (coalesce(p_search,'') = '' or 'Opening balance' ilike '%'||p_search||'%' or a."code" ilike '%'||p_search||'%'
           or coalesce(a."firstName",'') ilike '%'||p_search||'%' or coalesce(a."lastName",'') ilike '%'||p_search||'%'
           or coalesce(a."parent",'') ilike '%'||p_search||'%')
  ) s
  order by 2 desc, 1 desc;
$$;

drop function if exists hb_credits_list(text,text,date,date);
create or replace function hb_credits_list(p_shop_id text, p_search text default '', p_from date default null, p_to date default null)
returns table(id text, entry_date timestamp, account_id text, account_code text, account_name text, kind text, amount numeric, applied numeric, balance_effect numeric, method integer, memo text, reference text, source text, remaining numeric, reversal_of text, created_by text)
language sql stable as $$
  select s.* from (
    select
      p.id, p."paymentDate", a.id, a."code",
      coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
      case when p."payMethod" = 2 then 'APPLY' when p."payMethod" = 3 then 'REFUND'
           when p."reversalOfId" is not null and p.amount < 0 then 'REVERSE_' || case when p."payMethod" = 2 then 'APPLY' else 'REFUND' end
           else 'RECEIVE' end,
      round(p.amount, 2),
      round(coalesce((select sum(d."amountPaid") from "BillPaymentDetail" d where d."billPaymentId" = p.id), 0), 2),
      round(coalesce(p."creditAmount",0) - case when p."payMethod" in (2,3) then p.amount else 0 end, 2),
      p."payMethod", p.memo, coalesce(p."receiptNo", ''),
      p."creditSource",
      round(greatest(coalesce(p."creditOriginal",0) - coalesce(p."creditApplied",0) - coalesce(p."creditRefunded",0),0),2),
      p."reversalOfId", p."createdBy"
    from "BillPayment" p
    join "Account" a on a.id = p."payeeId" and a."shopId" = p."shopId"
    where p."shopId" = p_shop_id
      and (coalesce(p."creditAmount",0) > 0 or p."payMethod" in (2,3) or p."reversalOfId" is not null or coalesce(p."creditOriginal",0) > 0)
      and (p_from is null or p."paymentDate"::date >= p_from) and (p_to is null or p."paymentDate"::date <= p_to)
      and (coalesce(p_search,'') = '' or coalesce(p."receiptNo",'') ilike '%'||p_search||'%' or coalesce(p.memo,'') ilike '%'||p_search||'%'
           or a."code" ilike '%'||p_search||'%' or coalesce(a."firstName",'') ilike '%'||p_search||'%'
           or coalesce(a."lastName",'') ilike '%'||p_search||'%' or coalesce(a."parent",'') ilike '%'||p_search||'%')

    union all

    select 'opening:'||a.id, a."createdAt", a.id, a."code",
      coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
      'OPENING', round(a."openingBalance",2), 0::numeric, round(a."openingBalance",2),
      null::integer, 'Opening balance', 'Opening balance', 'OPENING'::text,
      round(greatest(coalesce(a."openingBalance",0)
        - coalesce((select sum(c.amount) from "CreditConsumption" c where c."shopId"=p_shop_id and c."lotId"='opening:'||a.id),0),0),2),
      null::text, null::text
    from "Account" a
    where a."shopId"=p_shop_id and not a."isCustomer" and coalesce(a."openingBalance",0) > 0
      and (p_from is null or a."createdAt"::date >= p_from) and (p_to is null or a."createdAt"::date <= p_to)
      and (coalesce(p_search,'') = '' or 'Opening balance' ilike '%'||p_search||'%' or a."code" ilike '%'||p_search||'%'
           or coalesce(a."firstName",'') ilike '%'||p_search||'%' or coalesce(a."lastName",'') ilike '%'||p_search||'%'
           or coalesce(a."parent",'') ilike '%'||p_search||'%')
  ) s
  order by 2 desc, 1 desc;
$$;

drop function if exists hb_payments_list(text,text,text,date,date);
create or replace function hb_payments_list(p_shop_id text, p_kind text default 'customer', p_search text default '', p_from date default null, p_to date default null)
returns table(id text, kind text, receipt_no text, account_id text, account_code text, account_name text, amount numeric, allocated numeric, unused numeric, pay_method integer, payment_date timestamp, memo text, detail_count integer, credit_source text, credit_original numeric, credit_applied numeric, credit_refunded numeric, reversal_of text)
language sql stable as $$
  select p.id, 'customer'::text, p."receiptNo", p."payeeId", a."code",
    coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
    p.amount,
    coalesce((select round(sum(d."amountPaid"),2) from "PaymentDetail" d where d."paymentId" = p.id),0),
    case when p."payMethod" in (2,3) then 0::numeric else round(coalesce(p."retainerAmount",0),2) end,
    p."payMethod", p."paymentDate", p.memo,
    (select count(*)::integer from "PaymentDetail" d where d."paymentId" = p.id),
    p."creditSource", p."creditOriginal", p."creditApplied", p."creditRefunded", p."reversalOfId"
  from "Payment" p join "Account" a on a.id = p."payeeId"
  where p."shopId" = p_shop_id and coalesce(p_kind,'customer') = 'customer'
    and (coalesce(p_search,'') = '' or coalesce(p."receiptNo",'') ilike '%'||p_search||'%' or coalesce(p.memo,'') ilike '%'||p_search||'%'
         or a."code" ilike '%'||p_search||'%' or coalesce(a."firstName",'') ilike '%'||p_search||'%'
         or coalesce(a."lastName",'') ilike '%'||p_search||'%' or coalesce(a."parent",'') ilike '%'||p_search||'%')
    and (p_from is null or p."paymentDate"::date >= p_from) and (p_to is null or p."paymentDate"::date <= p_to)

  union all

  select bp.id, 'distributor'::text, bp."receiptNo", bp."payeeId", a."code",
    coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
    bp.amount,
    coalesce((select round(sum(d."amountPaid"),2) from "BillPaymentDetail" d where d."billPaymentId" = bp.id),0),
    case when bp."payMethod" in (2,3) then 0::numeric else round(coalesce(bp."creditAmount",0),2) end,
    bp."payMethod", bp."paymentDate", bp.memo,
    (select count(*)::integer from "BillPaymentDetail" d where d."billPaymentId" = bp.id),
    bp."creditSource", bp."creditOriginal", bp."creditApplied", bp."creditRefunded", bp."reversalOfId"
  from "BillPayment" bp join "Account" a on a.id = bp."payeeId"
  where bp."shopId" = p_shop_id and coalesce(p_kind,'customer') = 'distributor'
    and (coalesce(p_search,'') = '' or coalesce(bp."receiptNo",'') ilike '%'||p_search||'%' or coalesce(bp.memo,'') ilike '%'||p_search||'%'
         or a."code" ilike '%'||p_search||'%' or coalesce(a."firstName",'') ilike '%'||p_search||'%'
         or coalesce(a."lastName",'') ilike '%'||p_search||'%' or coalesce(a."parent",'') ilike '%'||p_search||'%')
    and (p_from is null or bp."paymentDate"::date >= p_from) and (p_to is null or bp."paymentDate"::date <= p_to)
  order by 11 desc, 1;
$$;

-- ---------------------------------------------------------------------------
-- hb_payment_delete: block deletion while a credit lot is applied/refunded,
-- or while a reversal references the transaction.
-- ---------------------------------------------------------------------------
drop function if exists hb_payment_delete(text,text,text);
create or replace function hb_payment_delete(p_shop_id text, p_kind text, p_id text)
returns jsonb
language plpgsql
as $$
declare
  v_kind text := coalesce(p_kind,'customer');
  v_account_id text;
  v_method integer;
  v_amount numeric := 0;
  v_unused numeric := 0;
  v_effect numeric := 0;
  v_available numeric := 0;
  v_doc record;
  v_consumption record;
begin
  if v_kind not in ('customer','distributor') then return jsonb_build_object('ok',false,'code','bad_type'); end if;

  if v_kind = 'customer' then
    select p."payeeId", coalesce(p."retainerAmount",0), p."payMethod", p.amount
    into v_account_id, v_unused, v_method, v_amount
    from "Payment" p where p.id = p_id and p."shopId" = p_shop_id for update;
    if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;

    if v_unused > 0 and (
       exists (select 1 from "Payment" r where r."reversalOfId" = p_id and r."shopId" = p_shop_id)
       or exists (select 1 from "CreditConsumption" c where c."lotId" = p_id and c."shopId" = p_shop_id and c.amount <> 0)
    ) then
      return jsonb_build_object('ok',false,'code','credit_used');
    end if;
    if exists (select 1 from "Payment" r where r."reversalOfId" = p_id and r."shopId" = p_shop_id)
       or p_id in (select "reversalOfId" from "Payment" where "shopId" = p_shop_id) then
      return jsonb_build_object('ok',false,'code','credit_used');
    end if;

    v_effect := v_unused - case when v_method in (2,3) then v_amount else 0 end;
    select a."retainerAvailable" into v_available from "Account" a where a.id = v_account_id and a."shopId" = p_shop_id for update;
    if coalesce(v_available,0) - v_effect < -0.005 then return jsonb_build_object('ok',false,'code','credit_used'); end if;

    for v_consumption in select * from "CreditConsumption" where "targetId" = p_id and "shopId" = p_shop_id loop
      if v_consumption."lotId" not like 'opening:%' then
        if v_method = 2 then
          update "Payment" set "creditApplied" = round("creditApplied" - v_consumption.amount, 2) where id = v_consumption."lotId";
        elsif v_method = 3 then
          update "Payment" set "creditRefunded" = round("creditRefunded" - v_consumption.amount, 2) where id = v_consumption."lotId";
        end if;
      end if;
    end loop;
    delete from "CreditConsumption" where "targetId" = p_id and "shopId" = p_shop_id;

    for v_doc in select distinct d."invoiceId" from "PaymentDetail" d where d."paymentId" = p_id and d."shopId" = p_shop_id loop
      delete from "PaymentDetail" where "paymentId" = p_id and "invoiceId" is not distinct from v_doc."invoiceId" and "shopId" = p_shop_id;
      perform hb_invoice_recalc(p_shop_id, v_doc."invoiceId");
    end loop;
    delete from "PaymentDetail" where "paymentId" = p_id and "shopId" = p_shop_id;
    delete from "Payment" where id = p_id and "shopId" = p_shop_id;
    update "Account" set "retainerAvailable" = round("retainerAvailable" - v_effect, 2), "updatedAt" = now()
    where id = v_account_id and "shopId" = p_shop_id;
  else
    select bp."payeeId", coalesce(bp."creditAmount",0), bp."payMethod", bp.amount
    into v_account_id, v_unused, v_method, v_amount
    from "BillPayment" bp where bp.id = p_id and bp."shopId" = p_shop_id for update;
    if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;

    if v_unused > 0 and (
       exists (select 1 from "BillPayment" r where r."reversalOfId" = p_id and r."shopId" = p_shop_id)
       or exists (select 1 from "CreditConsumption" c where c."lotId" = p_id and c."shopId" = p_shop_id and c.amount <> 0)
    ) then
      return jsonb_build_object('ok',false,'code','credit_used');
    end if;
    if exists (select 1 from "BillPayment" r where r."reversalOfId" = p_id and r."shopId" = p_shop_id)
       or p_id in (select "reversalOfId" from "BillPayment" where "shopId" = p_shop_id) then
      return jsonb_build_object('ok',false,'code','credit_used');
    end if;

    v_effect := v_unused - case when v_method in (2,3) then v_amount else 0 end;
    select a."creditAvailable" into v_available from "Account" a where a.id = v_account_id and a."shopId" = p_shop_id for update;
    if coalesce(v_available,0) - v_effect < -0.005 then return jsonb_build_object('ok',false,'code','credit_used'); end if;

    for v_consumption in select * from "CreditConsumption" where "targetId" = p_id and "shopId" = p_shop_id loop
      if v_consumption."lotId" not like 'opening:%' then
        if v_method = 2 then
          update "BillPayment" set "creditApplied" = round("creditApplied" - v_consumption.amount, 2) where id = v_consumption."lotId";
        elsif v_method = 3 then
          update "BillPayment" set "creditRefunded" = round("creditRefunded" - v_consumption.amount, 2) where id = v_consumption."lotId";
        end if;
      end if;
    end loop;
    delete from "CreditConsumption" where "targetId" = p_id and "shopId" = p_shop_id;

    for v_doc in select distinct d."billId" from "BillPaymentDetail" d where d."billPaymentId" = p_id and d."shopId" = p_shop_id loop
      delete from "BillPaymentDetail" where "billPaymentId" = p_id and "billId" is not distinct from v_doc."billId" and "shopId" = p_shop_id;
      perform hb_bill_recalc(p_shop_id, v_doc."billId");
    end loop;
    delete from "BillPaymentDetail" where "billPaymentId" = p_id and "shopId" = p_shop_id;
    delete from "BillPayment" where id = p_id and "shopId" = p_shop_id;
    update "Account" set "creditAvailable" = round("creditAvailable" - v_effect, 2), "updatedAt" = now()
    where id = v_account_id and "shopId" = p_shop_id;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Invoice/bill overpayment becomes available retainer/credit (same shop/currency).
-- ---------------------------------------------------------------------------
drop function if exists hb_invoice_save(text,text,text,integer,timestamp,text,text,jsonb,numeric,text,boolean,numeric,numeric,numeric);
create or replace function hb_invoice_save(
  p_shop_id text, p_id text, p_account_id text, p_invoice_type integer,
  p_invoice_date timestamp, p_memo text, p_client text, p_details jsonb,
  p_amount_paid numeric default 0, p_receipt_no text default null,
  p_use_credit boolean default false, p_amount numeric default 0,
  p_markup numeric default 0, p_discount_pct numeric default 0,
  p_user_id text default null
)
returns jsonb
language plpgsql
as $$
declare
  v_id text := nullif(btrim(coalesce(p_id,'')),'');
  v_account_id text;
  v_type integer := coalesce(p_invoice_type,1);
  v_old_type integer;
  v_date timestamp := coalesce(p_invoice_date, now());
  v_number integer;
  v_line jsonb;
  v_ord integer := 0;
  v_count integer := 0;
  v_line_amount numeric; v_line_vat numeric; v_line_discount numeric;
  v_total numeric := 0; v_vat numeric := 0; v_discount numeric := 0; v_invoice_amount numeric;
  v_paid_before numeric; v_balance numeric; v_paid boolean;
  v_payment_id text;
  v_amount_paid numeric := round(greatest(coalesce(p_amount_paid,0),0),2);
  v_applied numeric := 0; v_over numeric := 0;
  v_old record;
  v_qty numeric; v_free numeric; v_units integer;
begin
  if v_type not in (1,2,3,4) then return jsonb_build_object('ok',false,'code','bad_type'); end if;
  select a.id into v_account_id from "Account" a
  where a.id=nullif(btrim(coalesce(p_account_id,'')),'') and a."shopId"=p_shop_id for update;
  if v_account_id is null then return jsonb_build_object('ok',false,'code','account_required'); end if;

  if v_type = 3 then
    if round(greatest(coalesce(p_amount,0),0),2) <= 0 then return jsonb_build_object('ok',false,'code','no_items'); end if;
  else
    if p_details is null or jsonb_typeof(p_details) <> 'array' or jsonb_array_length(p_details)=0 then return jsonb_build_object('ok',false,'code','no_items'); end if;
    for v_line in select value from jsonb_array_elements(p_details) loop
      if jsonb_typeof(v_line)='object' and nullif(btrim(coalesce(v_line->>'itemName','')),'') is not null then v_count := v_count + 1; end if;
    end loop;
    if v_count = 0 then return jsonb_build_object('ok',false,'code','no_items'); end if;
    v_count := 0;
  end if;

  if v_id is null then
    select (coalesce(max(case when i."invoiceNumber" > 0 then i."invoiceNumber" end),0)+1)::integer into v_number from "Invoice" i where i."shopId"=p_shop_id;
    insert into "Invoice"(id,"shopId","invoiceNumber","accountId","invoiceType","invoiceDate","client","memo","totalAmount","vatAmount","discountAmount","invoiceAmount","balance","paid","updatedAt")
    values (gen_random_uuid()::text,p_shop_id,v_number,v_account_id,v_type,v_date,nullif(btrim(coalesce(p_client,'')),''),nullif(btrim(coalesce(p_memo,'')),''),0,0,0,0,0,false,now())
    returning id into v_id;
  else
    select i."invoiceNumber", i."invoiceType" into v_number, v_old_type from "Invoice" i where i.id=v_id and i."shopId"=p_shop_id for update;
    if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;
    if coalesce(v_old_type,1) <> 3 then
      for v_old in select d."itemName", d.batch, d.qty, coalesce(d."totalUnits",0) as units from "InvoiceDetail" d where d."invoiceId"=v_id and d."shopId"=p_shop_id loop
        perform hb_item_stock_upsert(p_shop_id, v_old."itemName", null, v_old.batch, coalesce(v_old.qty,0), v_old.units, null, null);
      end loop;
    end if;
    delete from "InvoiceDetail" where "invoiceId"=v_id and "shopId"=p_shop_id;
    update "Invoice" set "accountId"=v_account_id,"invoiceType"=v_type,"invoiceDate"=v_date,"client"=nullif(btrim(coalesce(p_client,'')),''),"memo"=nullif(btrim(coalesce(p_memo,'')),''),"updatedAt"=now()
    where id=v_id and "shopId"=p_shop_id;
  end if;

  if v_type = 3 then
    v_total := round(greatest(coalesce(p_amount,0),0),2);
    v_vat := round(v_total * greatest(coalesce(p_markup,0),0) / 100, 2);
    v_discount := round((v_total + v_vat) * least(greatest(coalesce(p_discount_pct,0),0),100) / 100, 2);
    v_invoice_amount := round(v_total + v_vat - v_discount, 2);
  else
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
  end if;

  select coalesce(round(sum(pd."amountPaid"),2),0) into v_paid_before from "PaymentDetail" pd where pd."invoiceId"=v_id and pd."shopId"=p_shop_id;
  v_applied := round(least(v_amount_paid, greatest(v_invoice_amount - v_paid_before,0)),2);
  v_over := round(v_amount_paid - v_applied, 2);
  v_balance := round(v_invoice_amount - v_paid_before - v_applied,2);
  v_paid := v_balance <= 0 or v_type = 4;
  if v_paid then v_balance := 0; end if;

  if v_amount_paid > 0 or v_over > 0 then
    v_payment_id := gen_random_uuid()::text;
    insert into "Payment"(id,"shopId","payeeId",amount,"payMethod",retainer,"retainerAmount","creditSource","creditOriginal","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_payment_id,p_shop_id,v_account_id,v_amount_paid,1,v_over > 0,v_over,
            case when v_over > 0 then 'OVERPAYMENT' else 'PAYMENT' end, v_over, p_user_id,
            nullif(btrim(coalesce(p_memo,'')),''),v_date,nullif(btrim(coalesce(p_receipt_no,'')),''),now());
    if v_applied > 0 then
      insert into "PaymentDetail"(id,"shopId","paymentId","invoiceId","invoiceNumber","amountPaid","invoiceBalance","createdBy")
      values (gen_random_uuid()::text,p_shop_id,v_payment_id,v_id,v_number,v_applied,v_balance,p_user_id);
    end if;
    if v_over > 0 then
      update "Account" set "retainerAvailable" = round("retainerAvailable" + v_over, 2), "updatedAt" = now()
      where id = v_account_id and "shopId" = p_shop_id;
    end if;
  end if;

  update "Invoice" set "totalAmount"=v_total,"vatAmount"=v_vat,"discountAmount"=v_discount,"invoiceAmount"=v_invoice_amount,"balance"=v_balance,"paid"=v_paid,"updatedAt"=now()
  where id=v_id and "shopId"=p_shop_id;
  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok',true,'id',v_id,'invoice_number',v_number,'invoice_amount',v_invoice_amount,'balance',v_balance,'retainer',v_over,'credit_applied',0);
end;
$$;

drop function if exists hb_bill_save(text,text,text,text,integer,timestamp,text,text,jsonb,numeric,text,boolean,numeric,numeric,numeric);
create or replace function hb_bill_save(
  p_shop_id text, p_id text, p_account_id text, p_bill_number text, p_bill_type integer,
  p_bill_date timestamp, p_memo text, p_client text, p_details jsonb,
  p_amount_paid numeric default 0, p_receipt_no text default null,
  p_use_credit boolean default false, p_amount numeric default 0,
  p_markup numeric default 0, p_discount_pct numeric default 0,
  p_user_id text default null
)
returns jsonb
language plpgsql
as $$
declare
  v_id text := nullif(btrim(coalesce(p_id, '')), '');
  v_existing_id text;
  v_old_type integer;
  v_account_id text;
  v_number text := btrim(coalesce(p_bill_number, ''));
  v_bill_type integer := coalesce(p_bill_type, 1);
  v_bill_date timestamp := coalesce(p_bill_date, now());
  v_line jsonb;
  v_ord integer := 0;
  v_count integer := 0;
  v_qty numeric; v_free numeric; v_rate numeric; v_vat_pct numeric; v_disc_pct numeric;
  v_line_amount numeric; v_line_vat numeric; v_line_discount numeric;
  v_total numeric := 0; v_vat numeric := 0; v_discount numeric := 0; v_bill_amount numeric := 0;
  v_paid_before numeric := 0; v_due numeric := 0; v_balance numeric := 0; v_paid boolean := false;
  v_payment_id text;
  v_amount_paid numeric := round(greatest(coalesce(p_amount_paid, 0), 0), 2);
  v_cash_applied numeric := 0; v_over numeric := 0;
  v_old record;
begin
  if v_number = '' then return jsonb_build_object('ok', false, 'code', 'number_required'); end if;
  if v_bill_type not in (1, 2, 3) then return jsonb_build_object('ok', false, 'code', 'bad_type'); end if;

  select a.id into v_account_id
  from "Account" a
  where a.id = nullif(btrim(coalesce(p_account_id, '')), '') and a."shopId" = p_shop_id for update;
  if v_account_id is null then return jsonb_build_object('ok', false, 'code', 'account_required'); end if;

  if v_bill_type = 3 then
    if round(greatest(coalesce(p_amount,0),0),2) <= 0 then return jsonb_build_object('ok', false, 'code', 'no_items'); end if;
  else
    if p_details is null or jsonb_typeof(p_details) <> 'array' or jsonb_array_length(p_details) = 0 then
      return jsonb_build_object('ok', false, 'code', 'no_items');
    end if;
  end if;

  select b.id into v_existing_id
  from "Bill" b where b."shopId" = p_shop_id and b."billNumber" = v_number and (v_id is null or b.id <> v_id)
  limit 1;
  if v_existing_id is not null then return jsonb_build_object('ok', false, 'code', 'duplicate_number'); end if;

  if v_id is not null then
    select b."billType" into v_old_type from "Bill" b where b.id=v_id and b."shopId"=p_shop_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
    if exists (select 1 from "BillPaymentDetail" d where d."billId"=v_id and d."shopId"=p_shop_id) then
      return jsonb_build_object('ok', false, 'code', 'has_payments');
    end if;
    if coalesce(v_old_type, 1) <> 3 then
      for v_old in
        select d."itemName", d.batch, d.qty, coalesce(d."totalUnits",0) as units
        from "BillDetail" d where d."billId"=v_id and d."shopId"=p_shop_id
      loop
        perform hb_item_stock_reduce(p_shop_id, v_old."itemName", v_old.batch, coalesce(v_old.qty,0), v_old.units);
      end loop;
    end if;
    delete from "BillPaymentDetail" where "billId"=v_id and "shopId"=p_shop_id;
    delete from "BillPayment" p where p."shopId"=p_shop_id and p."payeeId"=v_account_id
      and not exists (select 1 from "BillPaymentDetail" d where d."billPaymentId"=p.id);
    delete from "BillDetail" where "billId"=v_id and "shopId"=p_shop_id;
    update "Bill" set "accountId"=v_account_id,"billNumber"=v_number,"billType"=v_bill_type,"billDate"=v_bill_date,"memo"=nullif(btrim(coalesce(p_memo,'')),''),"client"=nullif(btrim(coalesce(p_client,'')) ,''),"updatedAt"=now()
    where id=v_id and "shopId"=p_shop_id;
  else
    v_id := gen_random_uuid()::text;
    insert into "Bill"(id,"shopId","billNumber","accountId","billType","billDate","client","memo","totalAmount","vatAmount","discountAmount","billAmount","balance","paid","updatedAt")
    values (v_id,p_shop_id,v_number,v_account_id,v_bill_type,v_bill_date,nullif(btrim(coalesce(p_client,'')) ,''),nullif(btrim(coalesce(p_memo,'')) ,''),0,0,0,0,0,false,now());
  end if;

  if v_bill_type = 3 then
    v_total := round(greatest(coalesce(p_amount,0),0),2);
    v_vat := round(v_total * greatest(coalesce(p_markup,0),0) / 100, 2);
    v_discount := round((v_total + v_vat) * least(greatest(coalesce(p_discount_pct,0),0),100) / 100, 2);
    v_bill_amount := round(v_total + v_vat - v_discount, 2);
  else
    for v_line, v_ord in select value, ordinality from jsonb_array_elements(p_details) with ordinality loop
      if jsonb_typeof(v_line) <> 'object' then continue; end if;
      if nullif(btrim(coalesce(v_line->>'itemName','')), '') is null then continue; end if;
      v_qty := coalesce(nullif(v_line->>'qty','')::numeric,0);
      v_free := coalesce(nullif(v_line->>'free','')::numeric,0);
      v_rate := coalesce(nullif(v_line->>'rate','')::numeric,0);
      v_vat_pct := coalesce(nullif(v_line->>'vat','')::numeric,0);
      v_disc_pct := coalesce(nullif(v_line->>'discount','')::numeric,0);
      v_line_amount := round(v_qty * v_rate, 2);
      v_line_vat := round(v_line_amount * v_vat_pct / 100, 2);
      v_line_discount := round((v_line_amount + v_line_vat) * v_disc_pct / 100, 2);
      insert into "BillDetail"(id,"shopId","billId","itemName",pack,qty,"totalUnits",batch,mrp,"expDate",rate,discount,vat,amount,free,"hsnCode","sortOrder")
      values (gen_random_uuid()::text,p_shop_id,v_id,nullif(btrim(coalesce(v_line->>'itemName','')),''),nullif(btrim(coalesce(v_line->>'pack','')),''),v_qty,nullif(btrim(coalesce(v_line->>'totalUnits','')),'')::integer,nullif(btrim(coalesce(v_line->>'batch','')),''),nullif(v_line->>'mrp','')::numeric,nullif(v_line->>'expDate','')::timestamp,v_rate,v_disc_pct,v_vat_pct,v_line_amount,case when v_free=0 then null else v_free end,nullif(btrim(coalesce(v_line->>'hsnCode','')),''),(v_ord-1)::integer);
      perform hb_item_stock_upsert(p_shop_id, v_line->>'itemName', v_line->>'pack', v_line->>'batch', v_qty+v_free, coalesce(nullif(btrim(coalesce(v_line->>'totalUnits','')),'')::integer,0), nullif(v_line->>'mrp','')::numeric, nullif(v_line->>'expDate','')::timestamp);
      v_total := v_total + v_line_amount; v_vat := v_vat + v_line_vat; v_discount := v_discount + v_line_discount; v_count := v_count + 1;
    end loop;

    if v_count = 0 then return jsonb_build_object('ok', false, 'code', 'no_items'); end if;
    v_total := round(v_total,2); v_vat := round(v_vat,2); v_discount := round(v_discount,2);
    v_bill_amount := round(v_total + v_vat - v_discount, 2);
  end if;

  select coalesce(sum(d."amountPaid"),0) into v_paid_before from "BillPaymentDetail" d where d."billId"=v_id and d."shopId"=p_shop_id;
  v_due := greatest(round(v_bill_amount - v_paid_before, 2), 0);
  v_cash_applied := round(least(v_amount_paid, v_due), 2);
  v_over := round(v_amount_paid - v_cash_applied, 2);
  v_balance := round(v_bill_amount - v_paid_before - v_cash_applied, 2);
  v_paid := v_balance <= 0;
  if v_paid then v_balance := 0; end if;

  if v_amount_paid > 0 or v_over > 0 then
    v_payment_id := gen_random_uuid()::text;
    insert into "BillPayment"(id,"shopId","payeeId",amount,"payMethod",credit,"creditAmount","creditSource","creditOriginal","createdBy",memo,"paymentDate","receiptNo","updatedAt")
    values (v_payment_id,p_shop_id,v_account_id,v_amount_paid,1,v_over > 0,v_over,
            case when v_over > 0 then 'OVERPAYMENT' else 'PAYMENT' end, v_over, p_user_id,
            nullif(btrim(coalesce(p_memo,'')) ,''),v_bill_date,nullif(btrim(coalesce(p_receipt_no,'')) ,''),now());
    if v_cash_applied > 0 then
      insert into "BillPaymentDetail"(id,"shopId","billPaymentId","billId","billNumber","amountPaid","billBalance","createdBy")
      values (gen_random_uuid()::text,p_shop_id,v_payment_id,v_id,v_number,v_cash_applied,v_balance,p_user_id);
    end if;
    if v_over > 0 then
      update "Account" set "creditAvailable" = round("creditAvailable" + v_over, 2), "updatedAt" = now()
      where id = v_account_id and "shopId" = p_shop_id;
    end if;
  end if;

  update "Bill" set "totalAmount"=round(v_total,2),"vatAmount"=round(v_vat,2),"discountAmount"=round(v_discount,2),"billAmount"=v_bill_amount,"balance"=v_balance,"paid"=v_paid,"updatedAt"=now() where id=v_id and "shopId"=p_shop_id;
  perform hb_account_recalc_balance(p_shop_id, v_account_id);
  return jsonb_build_object('ok', true, 'id', v_id, 'bill_number', v_number, 'bill_amount', v_bill_amount, 'balance', v_balance, 'credit', v_over, 'credit_applied', 0);
end;
$$;
