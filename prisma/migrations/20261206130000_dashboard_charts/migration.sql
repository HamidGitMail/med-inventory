-- Dashboard chart series. p_months counts the current month backwards
-- (6 = current month plus the five before it).

drop function if exists hb_dashboard_monthly(text, integer);
create or replace function hb_dashboard_monthly(p_shop_id text, p_months integer default 6)
returns table (
  month_start date, sales numeric, purchases numeric, expenses numeric,
  received numeric, paid_out numeric
)
language sql stable as $$
  with bounds as (
    select date_trunc('month', current_date)::date as this_month,
           greatest(coalesce(p_months, 6), 1) as months
  ),
  months as (
    select gs::date as month_start
    from bounds b
    cross join lateral generate_series(
      (b.this_month - make_interval(months => b.months - 1))::timestamp,
      b.this_month::timestamp,
      interval '1 month'
    ) as gs
  )
  select m.month_start,
    coalesce((select round(sum(i."invoiceAmount"), 2) from "Invoice" i
      where i."shopId" = p_shop_id and i."invoiceNumber" > 0
        and date_trunc('month', i."invoiceDate")::date = m.month_start), 0),
    coalesce((select round(sum(b."billAmount"), 2) from "Bill" b
      where b."shopId" = p_shop_id and b."billNumber" <> b."accountId"
        and date_trunc('month', b."billDate")::date = m.month_start), 0),
    coalesce((select round(sum(l.amount), 2) from "ExpenseLog" l
      where l."shopId" = p_shop_id
        and date_trunc('month', l."entryDate")::date = m.month_start), 0),
    coalesce((select round(sum(p.amount), 2) from "Payment" p
      where p."shopId" = p_shop_id
        and date_trunc('month', p."paymentDate")::date = m.month_start), 0),
    coalesce((select round(sum(bp.amount), 2) from "BillPayment" bp
      where bp."shopId" = p_shop_id
        and date_trunc('month', bp."paymentDate")::date = m.month_start), 0)
  from months m
  order by m.month_start;
$$;

drop function if exists hb_dashboard_expense_split(text, integer, integer);
create or replace function hb_dashboard_expense_split(
  p_shop_id text, p_months integer default 6, p_limit integer default 6
)
returns table (expense text, amount numeric)
language sql stable as $$
  select l.expense, coalesce(round(sum(l.amount), 2), 0) as amount
  from "ExpenseLog" l
  where l."shopId" = p_shop_id
    and l."entryDate" >= (date_trunc('month', current_date)
      - make_interval(months => greatest(coalesce(p_months, 6), 1) - 1))::timestamp
  group by l.expense
  having sum(l.amount) > 0
  order by amount desc, l.expense asc
  limit greatest(coalesce(p_limit, 6), 1);
$$;

drop function if exists hb_dashboard_top_items(text, integer, integer);
create or replace function hb_dashboard_top_items(
  p_shop_id text, p_months integer default 6, p_limit integer default 5
)
returns table (item_name text, qty numeric, amount numeric)
language sql stable as $$
  select d."itemName", coalesce(round(sum(d.qty), 3), 0), coalesce(round(sum(d.amount), 2), 0)
  from "InvoiceDetail" d
  join "Invoice" i on i.id = d."invoiceId"
  where d."shopId" = p_shop_id and i."invoiceNumber" > 0
    and d."itemName" is not null and btrim(d."itemName") <> ''
    and i."invoiceDate" >= (date_trunc('month', current_date)
      - make_interval(months => greatest(coalesce(p_months, 6), 1) - 1))::timestamp
  group by d."itemName"
  order by sum(d.amount) desc, d."itemName" asc
  limit greatest(coalesce(p_limit, 5), 1);
$$;

drop function if exists hb_dashboard_top_accounts(text, text, integer);
create or replace function hb_dashboard_top_accounts(
  p_shop_id text, p_kind text default 'customer', p_limit integer default 5
)
returns table (account_name text, balance numeric)
language sql stable as $$
  select
    coalesce(
      nullif(btrim(concat_ws(' ', a."firstName", a."lastName")), ''),
      a.code
    ) as account_name,
    round(a.balance, 2) as balance
  from "Account" a
  where a."shopId" = p_shop_id
    and a.balance > 0
    and (
      coalesce(p_kind, 'customer') = 'all'
      or (p_kind = 'customer' and a."isCustomer")
      or (p_kind = 'distributor' and not a."isCustomer")
    )
  order by a.balance desc, a.code asc
  limit greatest(coalesce(p_limit, 5), 1);
$$;
