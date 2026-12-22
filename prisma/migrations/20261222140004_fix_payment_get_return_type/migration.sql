-- hb_payment_get return type must match hb_payments_list which gained columns
-- in the credit_advance_flows migration.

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
  credit_source   text,
  credit_original numeric,
  credit_applied  numeric,
  credit_refunded numeric,
  reversal_of     text
)
language sql
stable
as $$
  select *
  from hb_payments_list(p_shop_id, p_kind, '') x
  where x.id = p_id;
$$;
