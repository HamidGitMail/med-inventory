-- Refuse to delete a payment whose retainer/credit has already been used
-- (legacy PayBills.DeleteBillPayment: "Can't delete Credit payment when it is used!").
-- Otherwise the balance would be clamped at zero and silently lose money.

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
  v_available  numeric := 0;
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

    v_effect := v_unused - case when v_method in (2, 3) then v_amount else 0 end;
    select a."retainerAvailable" into v_available from "Account" a
    where a.id = v_account_id and a."shopId" = p_shop_id;
    if coalesce(v_available, 0) - v_effect < -0.005 then
      return jsonb_build_object('ok', false, 'code', 'credit_used');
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

    update "Account"
    set "retainerAvailable" = round("retainerAvailable" - v_effect, 2),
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

    v_effect := v_unused - case when v_method in (2, 3) then v_amount else 0 end;
    select a."creditAvailable" into v_available from "Account" a
    where a.id = v_account_id and a."shopId" = p_shop_id;
    if coalesce(v_available, 0) - v_effect < -0.005 then
      return jsonb_build_object('ok', false, 'code', 'credit_used');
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

    update "Account"
    set "creditAvailable" = round("creditAvailable" - v_effect, 2),
        "updatedAt" = now()
    where id = v_account_id and "shopId" = p_shop_id;
  end if;

  perform hb_account_recalc_balance(p_shop_id, v_account_id);

  return jsonb_build_object('ok', true);
end;
$$;
