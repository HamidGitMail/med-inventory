-- Add createdAt / createdBy to main business tables that are missing them.
-- Existing rows get now() for createdAt and NULL for createdBy.
-- Add data (JSONB) to AuditLog for structured change tracking.

-- ============================================================
-- 1. AuditLog: add data column
-- ============================================================
alter table "AuditLog" add column if not exists "data" jsonb;

-- ============================================================
-- 2. Invoice: add createdAt + createdBy
-- ============================================================
alter table "Invoice" add column if not exists "createdAt" timestamp(3) not null default now();
alter table "Invoice" add column if not exists "createdBy" text;

-- ============================================================
-- 3. Bill: add createdAt + createdBy
-- ============================================================
alter table "Bill" add column if not exists "createdAt" timestamp(3) not null default now();
alter table "Bill" add column if not exists "createdBy" text;

-- ============================================================
-- 4. Account: add createdBy (createdAt exists)
-- ============================================================
alter table "Account" add column if not exists "createdBy" text;

-- ============================================================
-- 5. Item: add createdBy (createdAt exists)
-- ============================================================
alter table "Item" add column if not exists "createdBy" text;

-- ============================================================
-- 6. Payment: add createdAt (createdBy exists)
-- ============================================================
alter table "Payment" add column if not exists "createdAt" timestamp(3) not null default now();

-- ============================================================
-- 7. BillPayment: add createdAt (createdBy exists)
-- ============================================================
alter table "BillPayment" add column if not exists "createdAt" timestamp(3) not null default now();

-- ============================================================
-- 8. CustomerCreditNote: add createdAt + createdBy
-- ============================================================
alter table "CustomerCreditNote" add column if not exists "createdAt" timestamp(3) not null default now();
alter table "CustomerCreditNote" add column if not exists "createdBy" text;

-- ============================================================
-- 9. DistributorCreditNote: add createdAt + createdBy
-- ============================================================
alter table "DistributorCreditNote" add column if not exists "createdAt" timestamp(3) not null default now();
alter table "DistributorCreditNote" add column if not exists "createdBy" text;

-- ============================================================
-- 10. ExpenseLog: add createdBy (createdAt exists)
-- ============================================================
alter table "ExpenseLog" add column if not exists "createdBy" text;

-- ============================================================
-- 11. Group: add createdBy (createdAt exists)
-- ============================================================
alter table "Group" add column if not exists "createdBy" text;

-- ============================================================
-- 12. Update hb_audit_add to accept data
-- ============================================================
drop function if exists hb_audit_add(text, text, text, text, text, text, text);

create or replace function hb_audit_add(
  p_shop_id text, p_user_id text, p_user_name text, p_action text,
  p_entity text, p_entity_id text, p_summary text, p_data jsonb default null
)
returns jsonb
language sql
as $$
  insert into "AuditLog" ("shopId", "userId", "userName", action, entity, "entityId", summary, data, "createdAt")
  values (p_shop_id, p_user_id, p_user_name, p_action, p_entity, p_entity_id, p_summary, p_data, now())
  returning jsonb_build_object('ok', true);
$$;

-- ============================================================
-- 13. Update hb_audit_list to include data
-- ============================================================
drop function if exists hb_audit_list(text, integer);

create or replace function hb_audit_list(p_shop_id text, p_limit integer default 200)
returns table (id text, created_at timestamp, user_name text, action text, entity text, entity_id text, summary text, data jsonb)
language sql
stable
as $$
  select a.id, a."createdAt", a."userName", a.action, a.entity, a."entityId", a.summary, a.data
  from "AuditLog" a
  where a."shopId" = p_shop_id
  order by a."createdAt" desc
  limit p_limit;
$$;

-- ============================================================
-- 14. Update list functions to include created_at / created_by
-- ============================================================

-- Invoices list: add created_at, created_by
drop function if exists hb_invoices_list(text, text, text, date, date);

create or replace function hb_invoices_list(
  p_shop_id text, p_filter text default 'all', p_search text default '',
  p_from date default null, p_to date default null
)
returns table(
  id text, invoice_number integer, invoice_type integer, invoice_date timestamp,
  account_id text, account_code text, account_name text,
  total_amount numeric, vat_amount numeric, discount_amount numeric, invoice_amount numeric,
  paid_amount numeric, balance numeric, paid boolean, memo text, client text, detail_count integer,
  created_at timestamp, created_by text
) language sql stable as $$
  select
    i."id", i."invoiceNumber", i."invoiceType", i."invoiceDate", i."accountId", a."code",
    coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code") as account_name,
    i."totalAmount", i."vatAmount", i."discountAmount", i."invoiceAmount",
    coalesce((select round(sum(pd."amountPaid"),2) from "PaymentDetail" pd where pd."invoiceId"=i."id" and pd."shopId"=i."shopId"),0) as paid_amount,
    i."balance", i."paid", i."memo", i."client",
    (select count(*)::integer from "InvoiceDetail" d where d."invoiceId"=i."id"),
    i."createdAt", (select u."displayName" from "User" u where u.id = i."createdBy" limit 1)
  from "Invoice" i
  join "Account" a on a."id"=i."accountId"
  where i."shopId"=p_shop_id
    and i."invoiceNumber" > 0
    and (coalesce(p_filter,'all')='all' or (p_filter='paid' and i."paid") or (p_filter='unpaid' and not i."paid"))
    and (coalesce(p_search,'')='' or cast(i."invoiceNumber" as text) ilike '%'||p_search||'%' or coalesce(i."memo",'') ilike '%'||p_search||'%' or coalesce(i."client",'') ilike '%'||p_search||'%' or a."code" ilike '%'||p_search||'%' or coalesce(a."firstName",'') ilike '%'||p_search||'%' or coalesce(a."lastName",'') ilike '%'||p_search||'%' or coalesce(a."parent",'') ilike '%'||p_search||'%')
    and (p_from is null or i."invoiceDate"::date >= p_from)
    and (p_to is null or i."invoiceDate"::date <= p_to)
  order by i."invoiceNumber" desc;
$$;

-- Bills list: add created_at, created_by
drop function if exists hb_bills_list(text, text, text, date, date);

create or replace function hb_bills_list(
  p_shop_id text, p_filter text default 'all', p_search text default '',
  p_from date default null, p_to date default null
)
returns table(
  id text, bill_number text, bill_type integer, bill_date timestamp,
  account_id text, account_code text, account_name text,
  total_amount numeric, vat_amount numeric, discount_amount numeric, bill_amount numeric,
  paid_amount numeric, balance numeric, paid boolean, memo text, client text, detail_count integer,
  created_at timestamp, created_by text
) language sql stable as $$
  select
    b."id", b."billNumber", b."billType", b."billDate", b."accountId", a."code",
    coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code") as account_name,
    b."totalAmount", b."vatAmount", b."discountAmount", b."billAmount",
    coalesce((select round(sum(bpd."amountPaid"),2) from "BillPaymentDetail" bpd where bpd."billId"=b."id" and bpd."shopId"=b."shopId"),0) as paid_amount,
    b."balance", b."paid", b."memo", b."client",
    (select count(*)::integer from "BillDetail" d where d."billId"=b."id"),
    b."createdAt", (select u."displayName" from "User" u where u.id = b."createdBy" limit 1)
  from "Bill" b
  join "Account" a on a."id"=b."accountId"
  where b."shopId"=p_shop_id
    and b."billNumber" <> b."accountId"
    and (coalesce(p_filter,'all')='all' or (p_filter='paid' and b."paid") or (p_filter='unpaid' and not b."paid"))
    and (coalesce(p_search,'')='' or b."billNumber" ilike '%'||p_search||'%' or coalesce(b."memo",'') ilike '%'||p_search||'%' or coalesce(b."client",'') ilike '%'||p_search||'%' or a."code" ilike '%'||p_search||'%' or coalesce(a."firstName",'') ilike '%'||p_search||'%' or coalesce(a."lastName",'') ilike '%'||p_search||'%' or coalesce(a."parent",'') ilike '%'||p_search||'%')
    and (p_from is null or b."billDate"::date >= p_from)
    and (p_to is null or b."billDate"::date <= p_to)
  order by b."billDate" desc, b."billNumber" desc;
$$;

-- Payments list (unified customer + distributor): add created_at, created_by
drop function if exists hb_payments_list(text, text, text, date, date);

create or replace function hb_payments_list(
  p_shop_id text,
  p_kind    text default 'customer',
  p_search  text default '',
  p_from    date default null,
  p_to      date default null
)
returns table (
  id           text,
  kind         text,
  receipt_no   text,
  account_id   text,
  account_code text,
  account_name text,
  amount       numeric,
  allocated    numeric,
  unused       numeric,
  pay_method   integer,
  payment_date timestamp,
  memo         text,
  detail_count integer,
  created_at   timestamp,
  created_by   text
)
language sql
stable
as $$
  select
    p.id, 'customer'::text, p."receiptNo", p."payeeId", a."code",
    coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
    p."amount",
    coalesce((select round(sum(d."amountPaid"), 2) from "PaymentDetail" d where d."paymentId" = p.id), 0),
    round(p."amount" - coalesce((select sum(d."amountPaid") from "PaymentDetail" d where d."paymentId" = p.id), 0), 2),
    p."payMethod", p."paymentDate", p.memo,
    (select count(*)::integer from "PaymentDetail" d where d."paymentId" = p.id),
    p."createdAt", (select u."displayName" from "User" u where u.id = p."createdBy" limit 1)
  from "Payment" p
  join "Account" a on a.id = p."payeeId"
  where p."shopId" = p_shop_id
    and coalesce(p_kind, 'customer') = 'customer'
    and (coalesce(p_search, '') = '' or coalesce(p."receiptNo", '') ilike '%' || p_search || '%' or coalesce(p.memo, '') ilike '%' || p_search || '%' or a."code" ilike '%' || p_search || '%' or coalesce(a."firstName", '') ilike '%' || p_search || '%' or coalesce(a."lastName", '') ilike '%' || p_search || '%' or coalesce(a."parent", '') ilike '%' || p_search || '%')
    and (p_from is null or p."paymentDate"::date >= p_from)
    and (p_to is null or p."paymentDate"::date <= p_to)

  union all

  select
    bp.id, 'distributor'::text, bp."receiptNo", bp."payeeId", a."code",
    coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
    bp."amount",
    coalesce((select round(sum(d."amountPaid"), 2) from "BillPaymentDetail" d where d."billPaymentId" = bp.id), 0),
    round(bp."amount" - coalesce((select sum(d."amountPaid") from "BillPaymentDetail" d where d."billPaymentId" = bp.id), 0), 2),
    bp."payMethod", bp."paymentDate", bp.memo,
    (select count(*)::integer from "BillPaymentDetail" d where d."billPaymentId" = bp.id),
    bp."createdAt", (select u."displayName" from "User" u where u.id = bp."createdBy" limit 1)
  from "BillPayment" bp
  join "Account" a on a.id = bp."payeeId"
  where bp."shopId" = p_shop_id
    and coalesce(p_kind, 'customer') = 'distributor'
    and (coalesce(p_search, '') = '' or coalesce(bp."receiptNo", '') ilike '%' || p_search || '%' or coalesce(bp.memo, '') ilike '%' || p_search || '%' or a."code" ilike '%' || p_search || '%' or coalesce(a."firstName", '') ilike '%' || p_search || '%' or coalesce(a."lastName", '') ilike '%' || p_search || '%' or coalesce(a."parent", '') ilike '%' || p_search || '%')
    and (p_from is null or bp."paymentDate"::date >= p_from)
    and (p_to is null or bp."paymentDate"::date <= p_to)

  order by 11 desc, 1;
$$;

-- Expense logs list: add created_at, created_by
drop function if exists hb_expense_logs_list(text, text);

create or replace function hb_expense_logs_list(p_shop_id text, p_search text default '')
returns table (
  id text, expense text, description text, entry_date timestamp,
  discount numeric, markup numeric, rate numeric, qty numeric, amount numeric,
  created_at timestamp, created_by text
)
language sql stable as $$
  select l.id, l.expense, l.description, l."entryDate", l.discount, l.markup, l.rate, l.qty, l.amount,
    l."createdAt", (select u."displayName" from "User" u where u.id = l."createdBy" limit 1)
  from "ExpenseLog" l
  where l."shopId" = p_shop_id
    and (
      coalesce(p_search, '') = ''
      or l.expense ilike '%' || p_search || '%'
      or coalesce(l.description, '') ilike '%' || p_search || '%'
    )
  order by l."entryDate" desc, l.id desc;
$$;

-- ============================================================
-- 15. Update save functions to set createdBy on INSERT
-- ============================================================

-- Trigger reads app.current_user_id session variable set by the app before writes
create or replace function trg_set_created_by()
returns trigger
language plpgsql
as $$
begin
  if new."createdBy" is null then
    begin
      new."createdBy" := current_setting('app.current_user_id', true);
    exception when others then
      -- no session variable set
    end;
  end if;
  return new;
end;
$$;

do $$
declare
  tbl text;
begin
  for tbl in select unnest(array['Invoice','Bill','Account','Item','CustomerCreditNote','DistributorCreditNote','ExpenseLog','Group']) loop
    execute format('drop trigger if exists set_created_by on %I', tbl);
    execute format('create trigger set_created_by before insert on %I for each row execute function trg_set_created_by()', tbl);
  end loop;
end;
$$;

-- Also add triggers for Payment and BillPayment (createdBy column already existed)
do $$
declare
  tbl text;
begin
  for tbl in select unnest(array['Payment','BillPayment']) loop
    execute format('drop trigger if exists set_created_by on %I', tbl);
    execute format('create trigger set_created_by before insert on %I for each row execute function trg_set_created_by()', tbl);
  end loop;
end;
$$;

-- ============================================================
-- 16. Customer credit notes list: add created_at, created_by
-- ============================================================
drop function if exists hb_customer_credit_notes_list(text, text, text, date, date);

create or replace function hb_customer_credit_notes_list(
  p_shop_id text, p_filter text default 'all', p_search text default '',
  p_from date default null, p_to date default null
) returns table(
  id text, credit_note_number integer, note_date timestamp, account_id text, account_code text, account_name text,
  total_amount numeric, vat_amount numeric, discount_amount numeric, note_amount numeric, balance numeric, paid boolean, memo text, client text, detail_count integer,
  total_qty numeric, total_units integer, batches text,
  created_at timestamp, created_by text
) language sql stable as $$
  select cn.id, cn."creditNoteNumber", cn."noteDate", cn."accountId", a.code,
    coalesce(nullif(btrim(concat_ws(' ', a.salutation, a."firstName", a."middleName", a."lastName")), ''), a.parent, a.code) as account_name,
    cn."totalAmount", cn."vatAmount", cn."discountAmount", cn."invoiceAmount",
    cn.balance, cn.paid, cn.memo, cn.client,
    agg.cnt::integer,
    agg.sum_qty, agg.sum_units::integer, agg.batches,
    cn."createdAt", (select u."displayName" from "User" u where u.id = cn."createdBy" limit 1)
  from "CustomerCreditNote" cn
  join "Account" a on a.id = cn."accountId"
  left join lateral (
    select count(*) as cnt,
           coalesce(sum(d.qty),0) as sum_qty,
           coalesce(sum(coalesce(d."totalUnits",0)),0) as sum_units,
           string_agg(distinct d.batch, ', ' order by d.batch) as batches
    from "CustomerCreditNoteDetail" d where d."noteId"=cn.id
  ) agg on true
  where cn."shopId" = p_shop_id
    and (coalesce(p_filter,'all')='all' or (p_filter='paid' and cn.paid) or (p_filter='unpaid' and not cn.paid))
    and (coalesce(p_search,'')='' or cast(cn."creditNoteNumber" as text) ilike '%'||p_search||'%' or coalesce(cn.memo,'') ilike '%'||p_search||'%' or coalesce(cn.client,'') ilike '%'||p_search||'%' or a.code ilike '%'||p_search||'%' or coalesce(a."firstName",'') ilike '%'||p_search||'%' or coalesce(a."lastName",'') ilike '%'||p_search||'%' or coalesce(a.parent,'') ilike '%'||p_search||'%')
    and (p_from is null or cn."noteDate"::date >= p_from)
    and (p_to is null or cn."noteDate"::date <= p_to)
  order by cn."creditNoteNumber" desc;
$$;

-- Distributor credit notes list: add created_at, created_by
drop function if exists hb_distributor_credit_notes_list(text, text, text, date, date);

create or replace function hb_distributor_credit_notes_list(
  p_shop_id text, p_filter text default 'all', p_search text default '',
  p_from date default null, p_to date default null
) returns table(
  id text, credit_note_number text, note_date timestamp, account_id text, account_code text, account_name text,
  total_amount numeric, vat_amount numeric, discount_amount numeric, note_amount numeric, balance numeric, paid boolean, memo text, detail_count integer,
  total_qty numeric, total_units integer, batches text,
  created_at timestamp, created_by text
) language sql stable as $$
  select cn.id, cn."creditNoteNumber", cn."noteDate", cn."accountId", a.code,
    coalesce(nullif(btrim(concat_ws(' ', a.salutation, a."firstName", a."middleName", a."lastName")), ''), a.parent, a.code) as account_name,
    cn."totalAmount", cn."vatAmount", cn."discountAmount", cn."billAmount",
    cn.balance, cn.paid, cn.memo,
    agg.cnt::integer,
    agg.sum_qty, agg.sum_units::integer, agg.batches,
    cn."createdAt", (select u."displayName" from "User" u where u.id = cn."createdBy" limit 1)
  from "DistributorCreditNote" cn
  join "Account" a on a.id = cn."accountId"
  left join lateral (
    select count(*) as cnt,
           coalesce(sum(d.qty),0) as sum_qty,
           coalesce(sum(coalesce(d."totalUnits",0)),0) as sum_units,
           string_agg(distinct d.batch, ', ' order by d.batch) as batches
    from "DistributorCreditNoteDetail" d where d."noteId"=cn.id
  ) agg on true
  where cn."shopId" = p_shop_id
    and (coalesce(p_filter,'all')='all' or (p_filter='paid' and cn.paid) or (p_filter='unpaid' and not cn.paid))
    and (coalesce(p_search,'')='' or cn."creditNoteNumber" ilike '%'||p_search||'%' or coalesce(cn.memo,'') ilike '%'||p_search||'%' or a.code ilike '%'||p_search||'%' or coalesce(a."firstName",'') ilike '%'||p_search||'%' or coalesce(a."lastName",'') ilike '%'||p_search||'%' or coalesce(a.parent,'') ilike '%'||p_search||'%')
    and (p_from is null or cn."noteDate"::date >= p_from)
    and (p_to is null or cn."noteDate"::date <= p_to)
  order by cn."noteDate" desc, cn."creditNoteNumber" desc;
$$;
