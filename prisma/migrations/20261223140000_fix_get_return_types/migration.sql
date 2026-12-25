-- Fix _get return types after created_by_and_audit_data added columns to _list functions.

-- hb_invoice_get: was 17 cols, hb_invoices_list now returns 19
drop function if exists hb_invoice_get(text, text);
create or replace function hb_invoice_get(p_shop_id text, p_id text)
returns table (
  id              text,
  invoice_number  integer,
  invoice_type    integer,
  invoice_date    timestamp,
  account_id      text,
  account_code    text,
  account_name    text,
  total_amount    numeric,
  vat_amount      numeric,
  discount_amount numeric,
  invoice_amount  numeric,
  paid_amount     numeric,
  balance         numeric,
  paid            boolean,
  memo            text,
  client          text,
  detail_count    integer,
  created_at      timestamp,
  created_by      text
)
language sql
stable
as $$
  select *
  from hb_invoices_list(p_shop_id, 'all', '')
  where id = p_id;
$$;

-- hb_bill_get: was 17 cols, hb_bills_list now returns 19
drop function if exists hb_bill_get(text, text);
create or replace function hb_bill_get(p_shop_id text, p_id text)
returns table (
  id              text,
  bill_number     text,
  bill_type       integer,
  bill_date       timestamp,
  account_id      text,
  account_code    text,
  account_name    text,
  total_amount    numeric,
  vat_amount      numeric,
  discount_amount numeric,
  bill_amount     numeric,
  paid_amount     numeric,
  balance         numeric,
  paid            boolean,
  memo            text,
  client          text,
  detail_count    integer,
  created_at      timestamp,
  created_by      text
)
language sql
stable
as $$
  select *
  from hb_bills_list(p_shop_id, 'all', '')
  where id = p_id;
$$;

-- hb_payment_get: match current hb_payments_list (15 cols after created_by_and_audit_data)
drop function if exists hb_payment_get(text, text, text);
create or replace function hb_payment_get(p_shop_id text, p_kind text, p_id text)
returns table (
  id              text,
  kind            text,
  receipt_no      text,
  account_id      text,
  account_code    text,
  account_name    text,
  amount          numeric,
  allocated       numeric,
  unused          numeric,
  pay_method      integer,
  payment_date    timestamp,
  memo            text,
  detail_count    integer,
  created_at      timestamp,
  created_by      text
)
language sql
stable
as $$
  select *
  from hb_payments_list(p_shop_id, p_kind, '') x
  where x.id = p_id;
$$;
