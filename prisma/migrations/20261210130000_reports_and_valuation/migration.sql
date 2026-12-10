-- Registers, valuation and tax/ageing reports. Cost is the most recent purchase rate
-- for the same item and batch, so profit and valuation are estimates, not FIFO costing.

create or replace function hb_item_last_cost(p_shop_id text, p_item_name text, p_batch text)
returns numeric
language sql stable as $$
  select coalesce((
    select bd.rate
    from "BillDetail" bd
    join "Bill" b on b.id = bd."billId" and b."shopId" = bd."shopId"
    where bd."shopId" = p_shop_id
      and lower(btrim(bd."itemName")) = lower(btrim(p_item_name))
      and bd.batch is not distinct from nullif(btrim(coalesce(p_batch, '')), '')
      and bd.rate is not null
    order by b."billDate" desc, b."updatedAt" desc
    limit 1
  ), 0);
$$;

create or replace function hb_item_sales_report(p_shop_id text, p_from date default null, p_to date default null)
returns table (
  item_name text, qty numeric, sales_amount numeric, vat_amount numeric,
  discount_amount numeric, net_amount numeric, cost numeric, profit numeric
)
language sql stable as $$
  with lines as (
    select coalesce(nullif(btrim(d."itemName"), ''), '(unnamed)') as item_name,
           d.batch, d.qty, d.amount,
           round(d.amount * coalesce(d.vat, 0) / 100, 2) as vat_amt,
           coalesce(d.discount, 0) as disc_pct
    from "InvoiceDetail" d
    join "Invoice" v on v.id = d."invoiceId" and v."shopId" = d."shopId"
    where d."shopId" = p_shop_id
      and v."invoiceType" <> 4
      and (p_from is null or v."invoiceDate"::date >= p_from)
      and (p_to is null or v."invoiceDate"::date <= p_to)
  ),
  priced as (
    select l.item_name, l.qty, l.amount, l.vat_amt,
           round((l.amount + l.vat_amt) * l.disc_pct / 100, 2) as disc_amt,
           l.qty * hb_item_last_cost(p_shop_id, l.item_name, l.batch) as line_cost
    from lines l
  )
  select p.item_name, sum(p.qty), sum(p.amount), sum(p.vat_amt), sum(p.disc_amt),
         sum(p.amount - p.disc_amt), sum(p.line_cost), sum(p.amount - p.disc_amt - p.line_cost)
  from priced p
  group by p.item_name
  order by sum(p.amount) desc;
$$;

create or replace function hb_stock_valuation(p_shop_id text)
returns table (
  item_name text, batch text, qty numeric, units integer, mrp numeric,
  cost_rate numeric, cost_value numeric, mrp_value numeric, exp_date timestamp
)
language sql stable as $$
  select i.name, s.batch, s.qty, coalesce(s.units, 0)::integer, s.mrp,
         c.cost_rate,
         round(s.qty * c.cost_rate, 2),
         round(s.qty * coalesce(s.mrp, 0), 2),
         s."expDate"
  from "ItemStock" s
  join "Item" i on i.id = s."itemId" and i."shopId" = s."shopId"
  cross join lateral (select hb_item_last_cost(p_shop_id, i.name, s.batch) as cost_rate) c
  where s."shopId" = p_shop_id
  order by i.name, s.batch;
$$;

create or replace function hb_hsn_summary(p_shop_id text, p_from date default null, p_to date default null)
returns table (hsn_code text, vat_rate numeric, taxable numeric, vat numeric, total numeric)
language sql stable as $$
  with lines as (
    select coalesce(nullif(btrim(d."hsnCode"), ''), '(none)') as hsn_code,
           coalesce(d.vat, 0) as vat_rate,
           d.amount,
           round(d.amount * coalesce(d.vat, 0) / 100, 2) as vat_amt
    from "InvoiceDetail" d
    join "Invoice" v on v.id = d."invoiceId" and v."shopId" = d."shopId"
    where d."shopId" = p_shop_id
      and v."invoiceType" <> 4
      and (p_from is null or v."invoiceDate"::date >= p_from)
      and (p_to is null or v."invoiceDate"::date <= p_to)
  )
  select l.hsn_code, l.vat_rate, sum(l.amount), sum(l.vat_amt), sum(l.amount + l.vat_amt)
  from lines l
  group by l.hsn_code, l.vat_rate
  order by l.hsn_code, l.vat_rate;
$$;

create or replace function hb_ageing(p_shop_id text, p_kind text, p_as_of date default current_date)
returns table (
  account_id text, account_code text, account_name text, phone text, credit_days integer,
  not_due numeric, d1_30 numeric, d31_60 numeric, d61_90 numeric, d90_plus numeric, total numeric
)
language sql stable as $$
  with docs as (
    select v."accountId" as account_id, v.balance as open_balance, v."invoiceDate"::date as doc_date
    from "Invoice" v
    join "Account" a on a.id = v."accountId" and a."shopId" = v."shopId"
    where v."shopId" = p_shop_id
      and p_kind = 'customer' and a."isCustomer"
      and v."invoiceNumber" > 0 and v.balance > 0
    union all
    select b."accountId", b.balance, b."billDate"::date
    from "Bill" b
    join "Account" a on a.id = b."accountId" and a."shopId" = b."shopId"
    where b."shopId" = p_shop_id
      and p_kind = 'distributor' and not a."isCustomer"
      and b."billNumber" <> b."accountId" and b.balance > 0
  ),
  aged as (
    select d.account_id, d.open_balance, p_as_of - (d.doc_date + a."creditDays") as days_over
    from docs d
    join "Account" a on a.id = d.account_id
  )
  select a.id, a.code,
         coalesce(nullif(btrim(concat_ws(' ', a.salutation, a."firstName", a."middleName", a."lastName")), ''), a.parent, a.code),
         coalesce(cc.mobile, cc.phone),
         a."creditDays",
         sum(case when g.days_over <= 0 then g.open_balance else 0 end),
         sum(case when g.days_over between 1 and 30 then g.open_balance else 0 end),
         sum(case when g.days_over between 31 and 60 then g.open_balance else 0 end),
         sum(case when g.days_over between 61 and 90 then g.open_balance else 0 end),
         sum(case when g.days_over > 90 then g.open_balance else 0 end),
         sum(g.open_balance)
  from aged g
  join "Account" a on a.id = g.account_id
  left join lateral (
    select ad.id from "Address" ad
    where ad."shopId" = a."shopId" and ad."entityId" = a.id
    order by ad."sortOrder" asc, ad.id asc limit 1
  ) ad on true
  left join lateral (
    select c.phone, c.mobile from "ContactCommunication" c
    where c."shopId" = a."shopId" and c."addressId" = ad.id
    order by c.id asc limit 1
  ) cc on true
  group by a.id, a.code, a.salutation, a."firstName", a."middleName", a."lastName", a.parent, a."creditDays", cc.phone, cc.mobile
  order by sum(g.open_balance) desc;
$$;

create or replace function hb_day_book(p_shop_id text, p_from date default null, p_to date default null)
returns table (entry_date date, receipts numeric, payments numeric, expenses numeric, net numeric)
language sql stable as $$
  with rec as (
    select p."paymentDate"::date as d,
           sum(case when p."payMethod" not in (2, 3) then p.amount else 0 end) as cash_in,
           sum(case when p."payMethod" = 3 then p.amount else 0 end) as refund_out
    from "Payment" p
    where p."shopId" = p_shop_id
      and (p_from is null or p."paymentDate"::date >= p_from)
      and (p_to is null or p."paymentDate"::date <= p_to)
    group by 1
  ),
  pay as (
    select p."paymentDate"::date as d,
           sum(case when p."payMethod" not in (2, 3) then p.amount else 0 end) as cash_out,
           sum(case when p."payMethod" = 3 then p.amount else 0 end) as refund_in
    from "BillPayment" p
    where p."shopId" = p_shop_id
      and (p_from is null or p."paymentDate"::date >= p_from)
      and (p_to is null or p."paymentDate"::date <= p_to)
    group by 1
  ),
  exp as (
    select e."entryDate"::date as d, sum(e.amount) as amt
    from "ExpenseLog" e
    where e."shopId" = p_shop_id
      and (p_from is null or e."entryDate"::date >= p_from)
      and (p_to is null or e."entryDate"::date <= p_to)
    group by 1
  ),
  days as (
    select d from rec union select d from pay union select d from exp
  )
  select dy.d,
         coalesce(r.cash_in, 0) + coalesce(pp.refund_in, 0),
         coalesce(pp.cash_out, 0) + coalesce(r.refund_out, 0),
         coalesce(x.amt, 0),
         (coalesce(r.cash_in, 0) + coalesce(pp.refund_in, 0))
           - (coalesce(pp.cash_out, 0) + coalesce(r.refund_out, 0)) - coalesce(x.amt, 0)
  from days dy
  left join rec r on r.d = dy.d
  left join pay pp on pp.d = dy.d
  left join exp x on x.d = dy.d
  order by dy.d desc;
$$;

create or replace function hb_profit_loss(p_shop_id text, p_from date default null, p_to date default null)
returns table (
  sales numeric, sales_returns numeric, net_sales numeric, cost_of_sales numeric,
  gross_profit numeric, expenses numeric, net_profit numeric
)
language sql stable as $$
  with s as (
    select coalesce(sum(v."totalAmount" - v."discountAmount"), 0) as amt
    from "Invoice" v
    where v."shopId" = p_shop_id and v."invoiceType" <> 4
      and (p_from is null or v."invoiceDate"::date >= p_from)
      and (p_to is null or v."invoiceDate"::date <= p_to)
  ),
  r as (
    select coalesce(sum(n."totalAmount" - n."discountAmount"), 0) as amt
    from "CustomerCreditNote" n
    where n."shopId" = p_shop_id
      and (p_from is null or n."noteDate"::date >= p_from)
      and (p_to is null or n."noteDate"::date <= p_to)
  ),
  c as (
    select coalesce(sum(i.cost), 0) as amt from hb_item_sales_report(p_shop_id, p_from, p_to) i
  ),
  x as (
    select coalesce(sum(e.amount), 0) as amt
    from "ExpenseLog" e
    where e."shopId" = p_shop_id
      and (p_from is null or e."entryDate"::date >= p_from)
      and (p_to is null or e."entryDate"::date <= p_to)
  )
  select s.amt, r.amt, s.amt - r.amt, c.amt, s.amt - r.amt - c.amt, x.amt, s.amt - r.amt - c.amt - x.amt
  from s, r, c, x;
$$;
