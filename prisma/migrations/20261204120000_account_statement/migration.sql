-- Account statement (legacy CustomerHistory / DistributorHistory): documents and
-- payments for one account, excluding opening-balance compensating documents
-- (customer invoiceNumber < 0, distributor billNumber = accountId).

create or replace function hb_account_balances(p_shop_id text, p_account_id text)
returns table(
  account_id text, is_customer boolean, balance numeric,
  retainer_available numeric, credit_available numeric
) language sql stable as $$
  select a.id, a."isCustomer", a.balance, a."retainerAvailable", a."creditAvailable"
  from "Account" a
  where a.id = p_account_id and a."shopId" = p_shop_id;
$$;

create or replace function hb_account_statement(p_shop_id text, p_account_id text)
returns table(
  entry_kind text, entry_id text, entry_date timestamp, reference text,
  amount numeric, doc_balance numeric, paid boolean, pay_method integer, unused numeric
) language sql stable as $$
  select s.* from (
    select 'document'::text, i.id, i."invoiceDate", i."invoiceNumber"::text,
           i."invoiceAmount", i.balance, i.paid, null::integer, null::numeric
    from "Invoice" i
    join "Account" a on a.id = i."accountId" and a."shopId" = i."shopId"
    where i."shopId" = p_shop_id and a.id = p_account_id
      and a."isCustomer" and i."invoiceNumber" > 0
    union all
    select 'payment'::text, p.id, p."paymentDate", coalesce(p."receiptNo", ''),
           p.amount, null::numeric, null::boolean, p."payMethod", p."retainerAmount"
    from "Payment" p
    join "Account" a on a.id = p."payeeId" and a."shopId" = p."shopId"
    where p."shopId" = p_shop_id and a.id = p_account_id and a."isCustomer"
    union all
    select 'document'::text, b.id, b."billDate", b."billNumber",
           b."billAmount", b.balance, b.paid, null::integer, null::numeric
    from "Bill" b
    join "Account" a on a.id = b."accountId" and a."shopId" = b."shopId"
    where b."shopId" = p_shop_id and a.id = p_account_id
      and not a."isCustomer" and b."billNumber" <> a.id
    union all
    select 'payment'::text, bp.id, bp."paymentDate", coalesce(bp."receiptNo", ''),
           bp.amount, null::numeric, null::boolean, bp."payMethod", bp."creditAmount"
    from "BillPayment" bp
    join "Account" a on a.id = bp."payeeId" and a."shopId" = bp."shopId"
    where bp."shopId" = p_shop_id and a.id = p_account_id and not a."isCustomer"
  ) s
  order by 3 desc;
$$;
