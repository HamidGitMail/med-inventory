-- Credit/retainer parity with legacy ReceivePayment/PayBills/bill & invoice save.
--
-- Retainer model (customer retainerAvailable, distributor creditAvailable):
--   a payment's effect on the balance E = unusedAmount - (method 2/3 ? amount : 0)
--   * normal receipt/payment: unused cash is stored as retainer/credit (E = +unused)
--   * method 2 "use retainer/credit": applies existing balance to documents (E = -applied)
--   * method 3 "refund retainer/credit": pays balance out (E = -amount)
--   Deleting a payment reverses E, so the balance returns exactly.
--
-- Bill/invoice save gains p_use_credit: apply existing retainer/credit instead of cash.
-- Overpayment on bills is saved as distributor credit (was silently dropped).
-- Bills with attached payments cannot be edited or deleted (legacy rule).

drop function if exists hb_bill_save(text, text, text, text, integer, timestamp, text, text, jsonb, numeric, text);
drop function if exists hb_invoice_save(text, text, text, integer, timestamp, text, text, jsonb, numeric, text);

create or replace function hb_payment_save(
  p_shop_id      text,
  p_kind         text,
  p_account_id   text,
  p_amount       numeric,
  p_pay_method   integer,
  p_payment_date timestamp,
  p_memo         text,
  p_receipt_no   text,
  p_allocations  jsonb
)
returns jsonb
language plpgsql
as $$
declare
  v_kind        text := coalesce(p_kind, 'customer');
  v_id          text;
  v_account_id  text;
  v_amount      numeric := round(coalesce(p_amount, 0), 2);
  v_date        timestamp := coalesce(p_payment_date, now());
  v_method      integer := coalesce(p_pay_method, 1);
  v_allocated   numeric := 0;
  v_unused      numeric := 0;
  v_available   numeric := 0;
  v_delta       numeric := 0;
  v_line        jsonb;
  v_doc_id      text;
  v_line_amount numeric;
  v_doc_balance numeric;
  v_doc_number  text;
begin
  if v_kind not in ('customer', 'distributor') then
    return jsonb_build_object('ok', false, 'code', 'bad_type');
  end if;

  if v_amount <= 0 then
    return jsonb_build_object('ok', false, 'code', 'amount_required');
  end if;

  if v_method < 1 or v_method > 7 then
    return jsonb_build_object('ok', false, 'code', 'bad_type');
  end if;

  select a.id into v_account_id
  from "Account" a
  where a.id = nullif(btrim(coalesce(p_account_id, '')), '')
    and a."shopId" = p_shop_id;

  if v_account_id is null then
    return jsonb_build_object('ok', false, 'code', 'account_required');
  end if;

  if p_allocations is not null and jsonb_typeof(p_allocations) <> 'array' then
    return jsonb_build_object('ok', false, 'code', 'bad_document');
  end if;

  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb)) e
    group by e ->> 'docId'
    having count(*) > 1
  ) then
    return jsonb_build_object('ok', false, 'code', 'bad_document');
  end if;

  for v_line in
    select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb))
  loop
    v_doc_id := nullif(btrim(coalesce(v_line ->> 'docId', '')), '');
    v_line_amount := round(coalesce(nullif(v_line ->> 'amount', '')::numeric, 0), 2);

    if v_doc_id is null or v_line_amount <= 0 then
      return jsonb_build_object('ok', false, 'code', 'bad_document');
    end if;

    if v_kind = 'customer' then
      select i.balance into v_doc_balance
      from "Invoice" i
      where i.id = v_doc_id
        and i."shopId" = p_shop_id
        and i."accountId" = v_account_id;
    else
      select b.balance into v_doc_balance
      from "Bill" b
      where b.id = v_doc_id
        and b."shopId" = p_shop_id
        and b."accountId" = v_account_id;
    end if;

    if v_doc_balance is null then
      return jsonb_build_object('ok', false, 'code', 'bad_document');
    end if;

    if v_line_amount > v_doc_balance + 0.005 then
      return jsonb_build_object('ok', false, 'code', 'over_allocated');
    end if;

    v_allocated := v_allocated + v_line_amount;
  end loop;

  v_allocated := round(v_allocated, 2);

  if v_allocated > v_amount + 0.005 then
    return jsonb_build_object('ok', false, 'code', 'over_allocated');
  end if;

  if v_kind = 'customer' then
    select a."retainerAvailable" into v_available from "Account" a
    where a.id = v_account_id and a."shopId" = p_shop_id;
  else
    select a."creditAvailable" into v_available from "Account" a
    where a.id = v_account_id and a."shopId" = p_shop_id;
  end if;
  v_available := coalesce(v_available, 0);

  if v_method = 2 then
    -- Use retainer/credit: the amount is what gets applied from the balance.
    if v_allocated <= 0 then
      return jsonb_build_object('ok', false, 'code', 'allocation_required');
    end if;
    if v_allocated > v_available + 0.005 then
      return jsonb_build_object('ok', false, 'code', 'insufficient_credit');
    end if;
    v_amount := v_allocated;
    v_unused := 0;
    v_delta := -v_allocated;
  elsif v_method = 3 then
    -- Refund retainer/credit: pays the balance out, no documents involved.
    if v_allocated > 0 or jsonb_array_length(coalesce(p_allocations, '[]'::jsonb)) > 0 then
      return jsonb_build_object('ok', false, 'code', 'bad_document');
    end if;
    if v_amount > v_available + 0.005 then
      return jsonb_build_object('ok', false, 'code', 'insufficient_credit');
    end if;
    v_unused := 0;
    v_delta := -v_amount;
  else
    v_unused := round(v_amount - v_allocated, 2);
    v_delta := v_unused;
  end if;

  v_id := gen_random_uuid()::text;

  if v_kind = 'customer' then
    insert into "Payment"
      (id, "shopId", "payeeId", amount, "payMethod", retainer,
       "retainerAmount", memo, "paymentDate", "receiptNo", "updatedAt")
    values
      (v_id, p_shop_id, v_account_id, v_amount, v_method, v_unused > 0,
       v_unused, nullif(btrim(coalesce(p_memo, '')), ''), v_date,
       nullif(btrim(coalesce(p_receipt_no, '')), ''), now());

    for v_line in
      select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb))
    loop
      v_doc_id := v_line ->> 'docId';
      v_line_amount := round((v_line ->> 'amount')::numeric, 2);

      select i."invoiceNumber"::text into v_doc_number
      from "Invoice" i
      where i.id = v_doc_id and i."shopId" = p_shop_id;

      insert into "PaymentDetail"
        (id, "shopId", "paymentId", "invoiceId", "invoiceNumber",
         "amountPaid", "invoiceBalance")
      values
        (gen_random_uuid()::text, p_shop_id, v_id, v_doc_id,
         v_doc_number::integer, v_line_amount, 0);
    end loop;

    for v_line in
      select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb))
    loop
      v_doc_id := v_line ->> 'docId';
      perform hb_invoice_recalc(p_shop_id, v_doc_id);

      select i.balance into v_doc_balance
      from "Invoice" i
      where i.id = v_doc_id and i."shopId" = p_shop_id;

      update "PaymentDetail"
      set "invoiceBalance" = v_doc_balance
      where "paymentId" = v_id
        and "invoiceId" = v_doc_id
        and "shopId" = p_shop_id;
    end loop;

    if v_delta <> 0 then
      update "Account"
      set "retainerAvailable" = "retainerAvailable" + v_delta,
          "updatedAt" = now()
      where id = v_account_id and "shopId" = p_shop_id;
    end if;
  else
    insert into "BillPayment"
      (id, "shopId", "payeeId", amount, "payMethod", credit,
       "creditAmount", memo, "paymentDate", "receiptNo", "updatedAt")
    values
      (v_id, p_shop_id, v_account_id, v_amount, v_method, v_unused > 0,
       v_unused, nullif(btrim(coalesce(p_memo, '')), ''), v_date,
       nullif(btrim(coalesce(p_receipt_no, '')), ''), now());

    for v_line in
      select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb))
    loop
      v_doc_id := v_line ->> 'docId';
      v_line_amount := round((v_line ->> 'amount')::numeric, 2);

      select b."billNumber" into v_doc_number
      from "Bill" b
      where b.id = v_doc_id and b."shopId" = p_shop_id;

      insert into "BillPaymentDetail"
        (id, "shopId", "billPaymentId", "billId", "billNumber",
         "amountPaid", "billBalance")
      values
        (gen_random_uuid()::text, p_shop_id, v_id, v_doc_id,
         v_doc_number, v_line_amount, 0);
    end loop;

    for v_line in
      select value from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb))
    loop
      v_doc_id := v_line ->> 'docId';
      perform hb_bill_recalc(p_shop_id, v_doc_id);

      select b.balance into v_doc_balance
      from "Bill" b
      where b.id = v_doc_id and b."shopId" = p_shop_id;

      update "BillPaymentDetail"
      set "billBalance" = v_doc_balance
      where "billPaymentId" = v_id
        and "billId" = v_doc_id
        and "shopId" = p_shop_id;
    end loop;

    if v_delta <> 0 then
      update "Account"
      set "creditAvailable" = "creditAvailable" + v_delta,
          "updatedAt" = now()
      where id = v_account_id and "shopId" = p_shop_id;
    end if;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);

  return jsonb_build_object(
    'ok', true,
    'id', v_id,
    'amount', v_amount,
    'allocated', v_allocated,
    'unused', v_unused
  );
end;
$$;

create or replace function hb_payment_delete(p_shop_id text, p_kind text, p_id text)
returns jsonb
language plpgsql
as $$
declare
  v_kind       text := coalesce(p_kind, 'customer');
  v_account_id text;
  v_method     integer;
  v_amount     numeric := 0;
  v_unused     numeric := 0;
  v_effect     numeric := 0;
  v_doc        record;
begin
  if v_kind not in ('customer', 'distributor') then
    return jsonb_build_object('ok', false, 'code', 'bad_type');
  end if;

  if v_kind = 'customer' then
    select p."payeeId", coalesce(p."retainerAmount", 0), p."payMethod", p.amount
    into v_account_id, v_unused, v_method, v_amount
    from "Payment" p
    where p.id = p_id and p."shopId" = p_shop_id;

    if not found then
      return jsonb_build_object('ok', false, 'code', 'not_found');
    end if;

    for v_doc in
      select distinct d."invoiceId"
      from "PaymentDetail" d
      where d."paymentId" = p_id and d."shopId" = p_shop_id
    loop
      delete from "PaymentDetail"
      where "paymentId" = p_id
        and "invoiceId" is not distinct from v_doc."invoiceId"
        and "shopId" = p_shop_id;

      perform hb_invoice_recalc(p_shop_id, v_doc."invoiceId");
    end loop;

    delete from "PaymentDetail" where "paymentId" = p_id and "shopId" = p_shop_id;
    delete from "Payment" where id = p_id and "shopId" = p_shop_id;

    v_effect := v_unused - case when v_method in (2, 3) then v_amount else 0 end;
    update "Account"
    set "retainerAvailable" = greatest("retainerAvailable" - v_effect, 0),
        "updatedAt" = now()
    where id = v_account_id and "shopId" = p_shop_id;
  else
    select bp."payeeId", coalesce(bp."creditAmount", 0), bp."payMethod", bp.amount
    into v_account_id, v_unused, v_method, v_amount
    from "BillPayment" bp
    where bp.id = p_id and bp."shopId" = p_shop_id;

    if not found then
      return jsonb_build_object('ok', false, 'code', 'not_found');
    end if;

    for v_doc in
      select distinct d."billId"
      from "BillPaymentDetail" d
      where d."billPaymentId" = p_id and d."shopId" = p_shop_id
    loop
      delete from "BillPaymentDetail"
      where "billPaymentId" = p_id
        and "billId" is not distinct from v_doc."billId"
        and "shopId" = p_shop_id;

      perform hb_bill_recalc(p_shop_id, v_doc."billId");
    end loop;

    delete from "BillPaymentDetail" where "billPaymentId" = p_id and "shopId" = p_shop_id;
    delete from "BillPayment" where id = p_id and "shopId" = p_shop_id;

    v_effect := v_unused - case when v_method in (2, 3) then v_amount else 0 end;
    update "Account"
    set "creditAvailable" = greatest("creditAvailable" - v_effect, 0),
        "updatedAt" = now()
    where id = v_account_id and "shopId" = p_shop_id;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function hb_bill_save(
  p_shop_id     text,
  p_id          text,
  p_account_id  text,
  p_bill_number text,
  p_bill_type   integer,
  p_bill_date   timestamp,
  p_memo        text,
  p_client      text,
  p_details     jsonb,
  p_amount_paid numeric default 0,
  p_receipt_no  text default null,
  p_use_credit  boolean default false
)
returns jsonb
language plpgsql
as $$
declare
  v_id           text := nullif(btrim(coalesce(p_id, '')), '');
  v_existing_id  text;
  v_old_type     integer;
  v_account_id   text;
  v_account_name text;
  v_number       text := btrim(coalesce(p_bill_number, ''));
  v_bill_type    integer := coalesce(p_bill_type, 1);
  v_bill_date    timestamp := coalesce(p_bill_date, now());
  v_line         jsonb;
  v_ord          integer := 0;
  v_count        integer := 0;
  v_qty          numeric;
  v_free         numeric;
  v_rate         numeric;
  v_vat_pct      numeric;
  v_disc_pct     numeric;
  v_line_amount  numeric;
  v_line_vat     numeric;
  v_line_discount numeric;
  v_total        numeric := 0;
  v_vat          numeric := 0;
  v_discount     numeric := 0;
  v_bill_amount  numeric := 0;
  v_paid_before  numeric := 0;
  v_due          numeric := 0;
  v_balance      numeric := 0;
  v_paid         boolean := false;
  v_payment_id   text;
  v_amount_paid  numeric := greatest(coalesce(p_amount_paid, 0), 0);
  v_cash_applied numeric := 0;
  v_credit_applied numeric := 0;
  v_unused       numeric := 0;
  v_available    numeric := 0;
  v_old          record;
begin
  if v_number = '' then
    return jsonb_build_object('ok', false, 'code', 'number_required');
  end if;

  if v_bill_type not in (1, 2, 3) then
    return jsonb_build_object('ok', false, 'code', 'bad_type');
  end if;

  select a.id,
         nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), '')
  into v_account_id, v_account_name
  from "Account" a
  where a.id = nullif(btrim(coalesce(p_account_id, '')), '')
    and a."shopId" = p_shop_id;

  if v_account_id is null then
    return jsonb_build_object('ok', false, 'code', 'account_required');
  end if;

  select b.id into v_existing_id
  from "Bill" b
  where b."shopId" = p_shop_id
    and b."billNumber" = v_number
    and (v_id is null or b.id <> v_id)
  limit 1;

  if v_existing_id is not null then
    return jsonb_build_object('ok', false, 'code', 'duplicate_number');
  end if;

  if p_details is null or jsonb_typeof(p_details) <> 'array' or jsonb_array_length(p_details) = 0 then
    return jsonb_build_object('ok', false, 'code', 'no_items');
  end if;

  for v_line in select value from jsonb_array_elements(p_details)
  loop
    if jsonb_typeof(v_line) = 'object'
       and nullif(btrim(coalesce(v_line ->> 'itemName', '')), '') is not null then
      v_count := v_count + 1;
    end if;
  end loop;
  if v_count = 0 then
    return jsonb_build_object('ok', false, 'code', 'no_items');
  end if;
  v_count := 0;

  if v_id is not null then
    select b.id, b."billType" into v_existing_id, v_old_type
    from "Bill" b
    where b.id = v_id and b."shopId" = p_shop_id;
    if v_existing_id is null then
      return jsonb_build_object('ok', false, 'code', 'not_found');
    end if;
    if exists (
      select 1 from "BillPaymentDetail" bpd
      where bpd."billId" = v_id and bpd."shopId" = p_shop_id
    ) then
      return jsonb_build_object('ok', false, 'code', 'has_payments');
    end if;
  end if;

  if v_id is null then
    v_id := gen_random_uuid()::text;
    insert into "Bill"
      (id, "shopId", "billNumber", "accountId", "billType", "billDate",
       "client", "memo", "totalAmount", "vatAmount", "discountAmount",
       "billAmount", balance, paid, "updatedAt")
    values
      (v_id, p_shop_id, v_number, v_account_id, v_bill_type, v_bill_date,
       case when v_bill_type = 2 then nullif(btrim(coalesce(p_client, '')), '') else v_account_name end,
       nullif(btrim(coalesce(p_memo, '')), ''), 0, 0, 0, 0, 0, false, now());
  else
    -- Reverse old stock before replacing lines (manual bills never added stock).
    if coalesce(v_old_type, 1) <> 3 then
      for v_old in
        select bd."itemName", bd.batch, bd.qty, coalesce(bd."totalUnits", 0) as units
        from "BillDetail" bd where bd."billId" = v_id and bd."shopId" = p_shop_id
      loop
        perform hb_item_stock_reduce(p_shop_id, v_old."itemName", v_old.batch, v_old.qty, v_old.units);
      end loop;
    end if;

    delete from "BillDetail" where "billId" = v_id and "shopId" = p_shop_id;

    update "Bill" set
      "billNumber" = v_number,
      "accountId"  = v_account_id,
      "billType"   = v_bill_type,
      "billDate"   = v_bill_date,
      "client"     = case when v_bill_type = 2 then nullif(btrim(coalesce(p_client, '')), '') else v_account_name end,
      memo         = nullif(btrim(coalesce(p_memo, '')), ''),
      "updatedAt"  = now()
    where id = v_id and "shopId" = p_shop_id;
  end if;

  for v_line in
    select value from jsonb_array_elements(p_details)
  loop
    v_ord := v_ord + 1;

    if jsonb_typeof(v_line) <> 'object' then
      continue;
    end if;

    if nullif(btrim(coalesce(v_line ->> 'itemName', '')), '') is null then
      continue;
    end if;

    v_qty := greatest(coalesce(nullif(v_line ->> 'qty', '')::numeric, 0), 0);
    v_free := greatest(coalesce(nullif(v_line ->> 'free', '')::numeric, 0), 0);
    if v_free > v_qty then v_free := v_qty; end if;
    v_rate := greatest(coalesce(nullif(v_line ->> 'rate', '')::numeric, 0), 0);
    v_vat_pct := greatest(coalesce(nullif(v_line ->> 'vat', '')::numeric, 0), 0);
    v_disc_pct := least(greatest(coalesce(nullif(v_line ->> 'discount', '')::numeric, 0), 0), 100);

    v_line_amount := round((v_qty - v_free) * v_rate, 2);
    v_line_vat := round(v_line_amount * v_vat_pct / 100.0, 2);
    v_line_discount := round((v_line_amount + v_line_vat) * v_disc_pct / 100.0, 2);

    insert into "BillDetail"
      (id, "shopId", "billId", "itemName", pack, qty, "totalUnits",
       batch, mrp, "expDate", rate, discount, vat, amount, free, "hsnCode", "sortOrder")
    values
      (gen_random_uuid()::text, p_shop_id, v_id,
       nullif(btrim(coalesce(v_line ->> 'itemName', '')), ''),
       nullif(btrim(coalesce(v_line ->> 'pack', '')), ''),
       v_qty,
       nullif(btrim(coalesce(v_line ->> 'totalUnits', '')), '')::integer,
       nullif(btrim(coalesce(v_line ->> 'batch', '')), ''),
       nullif(v_line ->> 'mrp', '')::numeric,
       nullif(v_line ->> 'expDate', '')::timestamp,
       v_rate, v_disc_pct, v_vat_pct, v_line_amount,
       case when v_free = 0 then null else v_free::int end,
       nullif(btrim(coalesce(v_line ->> 'hsnCode', '')), ''),
       (v_ord - 1)::integer);

    -- Manual bills do not update store stock.
    if v_bill_type <> 3 then
      perform hb_item_stock_upsert(
        p_shop_id,
        v_line ->> 'itemName',
        v_line ->> 'pack',
        v_line ->> 'batch',
        v_qty,
        coalesce(nullif(btrim(coalesce(v_line ->> 'totalUnits', '')), '')::integer, 0),
        nullif(v_line ->> 'mrp', '')::numeric,
        nullif(v_line ->> 'expDate', '')::timestamp
      );
    end if;

    v_total := v_total + v_line_amount;
    v_vat := v_vat + v_line_vat;
    v_discount := v_discount + v_line_discount;
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    return jsonb_build_object('ok', false, 'code', 'no_items');
  end if;

  v_total := round(v_total, 2);
  v_vat := round(v_vat, 2);
  v_discount := round(v_discount, 2);
  v_bill_amount := round(v_total + v_vat - v_discount, 2);

  select coalesce(round(sum(bpd."amountPaid"), 2), 0)
  into v_paid_before
  from "BillPaymentDetail" bpd
  where bpd."billId" = v_id and bpd."shopId" = p_shop_id;

  v_due := greatest(v_bill_amount - v_paid_before, 0);

  if coalesce(p_use_credit, false) then
    select a."creditAvailable" into v_available from "Account" a
    where a.id = v_account_id and a."shopId" = p_shop_id;
    v_credit_applied := round(least(v_amount_paid, coalesce(v_available, 0), v_due), 2);
  else
    v_cash_applied := round(least(v_amount_paid, v_due), 2);
    v_unused := round(v_amount_paid - v_cash_applied, 2);
  end if;

  if v_cash_applied > 0 or v_unused > 0 then
    -- Cash paid: unused part is saved as distributor credit.
    v_payment_id := gen_random_uuid()::text;
    insert into "BillPayment"
      (id, "shopId", "payeeId", amount, "payMethod", credit, "creditAmount",
       memo, "paymentDate", "receiptNo", "updatedAt")
    values
      (v_payment_id, p_shop_id, v_account_id, v_amount_paid, 1, v_unused > 0, v_unused,
       nullif(btrim(coalesce(p_memo, '')), ''), v_bill_date,
       nullif(btrim(coalesce(p_receipt_no, '')), ''), now());

    if v_cash_applied > 0 then
      insert into "BillPaymentDetail"
        (id, "shopId", "billPaymentId", "billId", "billNumber", "amountPaid", "billBalance")
      values
        (gen_random_uuid()::text, p_shop_id, v_payment_id, v_id, v_number, v_cash_applied, 0);
    end if;

    if v_unused > 0 then
      update "Account"
      set "creditAvailable" = "creditAvailable" + v_unused, "updatedAt" = now()
      where id = v_account_id and "shopId" = p_shop_id;
    end if;
  elsif v_credit_applied > 0 then
    -- Use credit: applied from the distributor's existing credit, no cash.
    v_payment_id := gen_random_uuid()::text;
    insert into "BillPayment"
      (id, "shopId", "payeeId", amount, "payMethod", credit, "creditAmount",
       memo, "paymentDate", "receiptNo", "updatedAt")
    values
      (v_payment_id, p_shop_id, v_account_id, v_credit_applied, 2, false, 0,
       nullif(btrim(coalesce(p_memo, '')), ''), v_bill_date,
       nullif(btrim(coalesce(p_receipt_no, '')), ''), now());

    insert into "BillPaymentDetail"
      (id, "shopId", "billPaymentId", "billId", "billNumber", "amountPaid", "billBalance")
    values
      (gen_random_uuid()::text, p_shop_id, v_payment_id, v_id, v_number, v_credit_applied, 0);

    update "Account"
    set "creditAvailable" = "creditAvailable" - v_credit_applied, "updatedAt" = now()
    where id = v_account_id and "shopId" = p_shop_id;
  end if;

  v_paid_before := v_paid_before + v_cash_applied + v_credit_applied;
  v_balance := round(v_bill_amount - v_paid_before, 2);
  v_paid := v_balance <= 0;
  if v_paid then v_balance := 0; end if;

  update "Bill" set
    "totalAmount"    = v_total,
    "vatAmount"      = v_vat,
    "discountAmount" = v_discount,
    "billAmount"     = v_bill_amount,
    balance          = v_balance,
    paid             = v_paid,
    "updatedAt"      = now()
  where id = v_id and "shopId" = p_shop_id;

  update "BillPaymentDetail" set "billBalance" = v_balance
  where "billId" = v_id and "shopId" = p_shop_id;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);

  return jsonb_build_object(
    'ok', true, 'id', v_id, 'bill_number', v_number,
    'bill_amount', v_bill_amount, 'balance', v_balance,
    'credit_applied', v_credit_applied, 'unused', v_unused
  );
end;
$$;

create or replace function hb_bill_delete(p_shop_id text, p_id text)
returns jsonb
language plpgsql
as $$
declare
  v_account_id text;
  v_bill_type  integer;
  v_old record;
begin
  select b."accountId", b."billType" into v_account_id, v_bill_type
  from "Bill" b
  where b.id = p_id and b."shopId" = p_shop_id;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  if exists (
    select 1 from "BillPaymentDetail" bpd
    where bpd."billId" = p_id and bpd."shopId" = p_shop_id
  ) then
    return jsonb_build_object('ok', false, 'code', 'has_payments');
  end if;

  if coalesce(v_bill_type, 1) <> 3 then
    for v_old in
      select bd."itemName", bd.batch, bd.qty, coalesce(bd."totalUnits", 0) as units
      from "BillDetail" bd where bd."billId" = p_id and bd."shopId" = p_shop_id
    loop
      perform hb_item_stock_reduce(p_shop_id, v_old."itemName", v_old.batch, v_old.qty, v_old.units);
    end loop;
  end if;

  delete from "BillPayment" bp
  where bp."shopId" = p_shop_id
    and bp."payeeId" = v_account_id
    and not exists (
      select 1 from "BillPaymentDetail" bpd where bpd."billPaymentId" = bp.id
    )
    and coalesce(bp."creditAmount", 0) <= 0;

  delete from "Bill" where id = p_id and "shopId" = p_shop_id;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function hb_invoice_save(
  p_shop_id text, p_id text, p_account_id text, p_invoice_type integer,
  p_invoice_date timestamp, p_memo text, p_client text, p_details jsonb,
  p_amount_paid numeric default 0, p_receipt_no text default null,
  p_use_credit boolean default false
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
  v_available numeric := 0;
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
    select i."invoiceNumber", i."invoiceType" into v_number, v_old_type from "Invoice" i where i.id=v_id and i."shopId"=p_shop_id for update;
    if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;
    -- restore stock from old details before replacing (manual invoices never deducted)
    if coalesce(v_old_type,1) <> 3 then
      for v_old in
        select d."itemName", d.batch, d.qty, coalesce(d."totalUnits",0) as units
        from "InvoiceDetail" d where d."invoiceId"=v_id and d."shopId"=p_shop_id
      loop
        perform hb_item_stock_upsert(p_shop_id, v_old."itemName", null, v_old.batch, coalesce(v_old.qty,0), v_old.units, null, null);
      end loop;
    end if;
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
    -- Manual invoices do not touch store stock.
    if v_type <> 3 then
      perform hb_item_stock_reduce(p_shop_id, v_line->>'itemName', v_line->>'batch', v_qty, v_units);
    end if;
    v_total := v_total + v_line_amount; v_vat := v_vat + v_line_vat; v_discount := v_discount + v_line_discount; v_count := v_count + 1;
  end loop;

  if v_count = 0 then return jsonb_build_object('ok',false,'code','no_items'); end if;
  v_total := round(v_total,2); v_vat := round(v_vat,2); v_discount := round(v_discount,2);
  v_invoice_amount := round(v_total + v_vat - v_discount, 2);
  select coalesce(round(sum(pd."amountPaid"),2),0) into v_paid_before from "PaymentDetail" pd where pd."invoiceId"=v_id and pd."shopId"=p_shop_id;

  if coalesce(p_use_credit, false) then
    -- Use retainer: applied from the customer's existing retainer, no cash.
    select a."retainerAvailable" into v_available from "Account" a where a.id=v_account_id and a."shopId"=p_shop_id;
    v_applied := round(least(v_amount_paid, coalesce(v_available,0), greatest(v_invoice_amount - v_paid_before,0)),2);
    v_unused := 0;
  else
    v_applied := least(v_amount_paid, greatest(v_invoice_amount - v_paid_before,0));
    v_unused := round(v_amount_paid - v_applied,2);
  end if;
  v_balance := round(v_invoice_amount - v_paid_before - v_applied,2);
  v_paid := v_balance <= 0 or v_type = 4;
  if v_paid then v_balance := 0; end if;

  if coalesce(p_use_credit, false) then
    if v_applied > 0 then
      v_payment_id := gen_random_uuid()::text;
      insert into "Payment"(id,"shopId","payeeId",amount,"payMethod",retainer,"retainerAmount",memo,"paymentDate","receiptNo","updatedAt")
      values (v_payment_id,p_shop_id,v_account_id,v_applied,2,false,0,nullif(btrim(coalesce(p_memo,'')),''),v_date,nullif(btrim(coalesce(p_receipt_no,'')),''),now());
      insert into "PaymentDetail"(id,"shopId","paymentId","invoiceId","invoiceNumber","amountPaid","invoiceBalance")
      values (gen_random_uuid()::text,p_shop_id,v_payment_id,v_id,v_number,v_applied,v_balance);
      update "Account" set "retainerAvailable"="retainerAvailable"-v_applied, "updatedAt"=now() where id=v_account_id and "shopId"=p_shop_id;
    end if;
  elsif v_amount_paid > 0 then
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
  return jsonb_build_object('ok',true,'id',v_id,'invoice_number',v_number,'invoice_amount',v_invoice_amount,'balance',v_balance,'retainer',v_unused,'credit_applied',case when coalesce(p_use_credit,false) then v_applied else 0 end);
end;
$$;
