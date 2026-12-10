-- Opening balance is an advance, not an unpaid document.
-- The credit-note migration (which sorts after 20261206140000 on a fresh deploy)
-- had put the opening back into Account.balance. Re-assert the advance semantics
-- while keeping the credit-note rows in the statement, and re-derive every
-- balance from documents only.

create or replace function hb_account_recalc_balance(p_shop_id text, p_account_id text)
returns void language plpgsql as $$
declare
  v_is_customer boolean := true;
  v_credit_note_total numeric := 0;
begin
  select a."isCustomer" into v_is_customer
  from "Account" a where a.id=p_account_id and a."shopId"=p_shop_id;
  if not found then return; end if;

  if v_is_customer then
    select coalesce(sum(cn."invoiceAmount"),0) into v_credit_note_total
    from "CustomerCreditNote" cn
    where cn."shopId"=p_shop_id and cn."accountId"=p_account_id;
    update "Account" a set balance = round(
      coalesce((select sum(i.balance) from "Invoice" i
                where i."shopId"=p_shop_id and i."accountId"=p_account_id and i."invoiceNumber" > 0),0)
      - v_credit_note_total, 2), "updatedAt"=now()
    where a.id=p_account_id and a."shopId"=p_shop_id;
  else
    select coalesce(sum(cn."billAmount"),0) into v_credit_note_total
    from "DistributorCreditNote" cn
    where cn."shopId"=p_shop_id and cn."accountId"=p_account_id;
    update "Account" a set balance = round(
      coalesce((select sum(b.balance) from "Bill" b
                where b."shopId"=p_shop_id and b."accountId"=p_account_id and b."billNumber" <> b."accountId"),0)
      - v_credit_note_total, 2), "updatedAt"=now()
    where a.id=p_account_id and a."shopId"=p_shop_id;
  end if;
end;
$$;

create or replace function hb_account_statement(p_shop_id text, p_account_id text)
returns table(
  entry_kind text, entry_id text, entry_date timestamp, reference text,
  amount numeric, doc_balance numeric, paid boolean, pay_method integer, unused numeric
) language sql stable as $$
  select * from (
    select 'opening'::text as entry_kind, a.id as entry_id, a."createdAt" as entry_date,
           case when a."isCustomer" then 'Opening retainer' else 'Opening credit' end as reference,
           a."openingBalance" as amount, null::numeric as doc_balance, null::boolean as paid,
           null::integer as pay_method, null::numeric as unused
    from "Account" a
    where a.id = p_account_id and a."shopId" = p_shop_id and coalesce(a."openingBalance",0) <> 0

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

-- Clear any opening that the credit-note migration added back into the open balance.
update "Account" a
set balance = round(case
  when a."isCustomer" then
    coalesce((select sum(i.balance) from "Invoice" i
              where i."shopId"=a."shopId" and i."accountId"=a.id and i."invoiceNumber" > 0),0)
    - coalesce((select sum(cn."invoiceAmount") from "CustomerCreditNote" cn
                where cn."shopId"=a."shopId" and cn."accountId"=a.id),0)
  else
    coalesce((select sum(b.balance) from "Bill" b
              where b."shopId"=a."shopId" and b."accountId"=a.id and b."billNumber" <> b."accountId"),0)
    - coalesce((select sum(cn."billAmount") from "DistributorCreditNote" cn
                where cn."shopId"=a."shopId" and cn."accountId"=a.id),0)
end, 2);
