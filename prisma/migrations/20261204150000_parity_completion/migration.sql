-- Parity completion: item default prices/taxes, per-account item lists,
-- Change ID, and quick bill/invoice contact details.

-- ---------------------------------------------------------------------------
-- Item default prices and taxes (legacy ItemPricesAndTaxes)
-- ---------------------------------------------------------------------------

create or replace function hb_item_tax_list(p_shop_id text)
returns table(
  id text, item_id text, item_name text, batch text,
  bill_discount numeric, bill_vat numeric, invoice_discount numeric, invoice_markup numeric,
  default_rate numeric, default_mrp numeric
) language sql stable as $$
  select t.id, t."itemId", i.name, t.batch, t."billDiscount", t."billVat",
         t."invoiceDiscount", t."invoiceMarkup", t."defaultRate", t."defaultMrp"
  from "ItemPriceTax" t
  join "Item" i on i.id = t."itemId" and i."shopId" = t."shopId"
  where t."shopId" = p_shop_id
  order by i.name, t.batch nulls first;
$$;

create or replace function hb_item_tax_save(
  p_shop_id text, p_id text, p_item_id text, p_batch text,
  p_bill_discount numeric, p_bill_vat numeric,
  p_invoice_discount numeric, p_invoice_markup numeric,
  p_default_rate numeric, p_default_mrp numeric
) returns jsonb language plpgsql as $$
declare
  v_id    text := nullif(btrim(coalesce(p_id, '')), '');
  v_batch text := nullif(upper(btrim(coalesce(p_batch, ''))), '');
begin
  if not exists (select 1 from "Item" i where i.id = p_item_id and i."shopId" = p_shop_id) then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  if v_id is null then
    select t.id into v_id from "ItemPriceTax" t
    where t."shopId" = p_shop_id and t."itemId" = p_item_id
      and coalesce(t.batch, '') = coalesce(v_batch, '')
    limit 1;
  end if;

  if v_id is null then
    v_id := gen_random_uuid()::text;
    insert into "ItemPriceTax"
      (id, "shopId", "itemId", batch, "billDiscount", "billVat", "invoiceDiscount",
       "invoiceMarkup", "defaultRate", "defaultMrp", "createdAt", "updatedAt")
    values
      (v_id, p_shop_id, p_item_id, v_batch, p_bill_discount, p_bill_vat, p_invoice_discount,
       p_invoice_markup, p_default_rate, p_default_mrp, now(), now());
  else
    update "ItemPriceTax" set
      "itemId" = p_item_id, batch = v_batch, "billDiscount" = p_bill_discount,
      "billVat" = p_bill_vat, "invoiceDiscount" = p_invoice_discount,
      "invoiceMarkup" = p_invoice_markup, "defaultRate" = p_default_rate,
      "defaultMrp" = p_default_mrp, "updatedAt" = now()
    where id = v_id and "shopId" = p_shop_id;
    if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'code', 'duplicate');
end;
$$;

create or replace function hb_item_tax_delete(p_shop_id text, p_id text)
returns jsonb language plpgsql as $$
begin
  delete from "ItemPriceTax" where id = p_id and "shopId" = p_shop_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Defaults for one item line: exact batch row, else item-level row, else global
-- settings (legacy: a zero item discount falls back to the global setting).
create or replace function hb_item_defaults_lookup(p_shop_id text, p_item_name text, p_batch text)
returns table(
  default_rate numeric, default_mrp numeric, bill_discount numeric,
  bill_vat numeric, invoice_discount numeric, invoice_markup numeric
) language plpgsql stable as $$
declare
  v_row record;
  v_bill_discount numeric;
  v_bill_vat numeric;
  v_inv_discount numeric;
  v_inv_markup numeric;
begin
  select t."defaultRate", t."defaultMrp", t."billDiscount", t."billVat",
         t."invoiceDiscount", t."invoiceMarkup"
  into v_row
  from "ItemPriceTax" t
  join "Item" i on i.id = t."itemId" and i."shopId" = t."shopId"
  where t."shopId" = p_shop_id
    and lower(i.name) = lower(btrim(coalesce(p_item_name, '')))
    and (t.batch is null or upper(btrim(t.batch)) = upper(btrim(coalesce(p_batch, ''))))
  order by (upper(btrim(coalesce(t.batch, ''))) = upper(btrim(coalesce(p_batch, '')))) desc
  limit 1;

  select
    max(case when g."paramName" = 'BillDiscount' then nullif(g."paramValue", '')::numeric end),
    max(case when g."paramName" = 'BillVat' then nullif(g."paramValue", '')::numeric end),
    max(case when g."paramName" = 'InvoiceDiscount' then nullif(g."paramValue", '')::numeric end),
    max(case when g."paramName" = 'InvoiceMarkup' then nullif(g."paramValue", '')::numeric end)
  into v_bill_discount, v_bill_vat, v_inv_discount, v_inv_markup
  from "GlobalSetting" g
  where g."shopId" = p_shop_id;

  return query select
    v_row."defaultRate",
    v_row."defaultMrp",
    coalesce(nullif(v_row."billDiscount", 0), v_bill_discount, 0),
    coalesce(nullif(v_row."billVat", 0), v_bill_vat, 0),
    coalesce(nullif(v_row."invoiceDiscount", 0), v_inv_discount, 0),
    coalesce(nullif(v_row."invoiceMarkup", 0), v_inv_markup, 0);
end;
$$;

-- ---------------------------------------------------------------------------
-- Per-account item lists (legacy CustomerItemControl / DistributorItemControl).
-- An account with no rows can use every item.
-- ---------------------------------------------------------------------------

create or replace function hb_account_item_restrictions(p_shop_id text)
returns table(account_id text, item_name text) language sql stable as $$
  select c."accountId", c."itemName" from "CustomerItemControl" c
  where c."shopId" = p_shop_id and c."itemName" is not null
  union all
  select d."accountId", d."itemName" from "DistributorItemControl" d
  where d."shopId" = p_shop_id and d."itemName" is not null;
$$;

create or replace function hb_account_items_save(p_shop_id text, p_account_id text, p_items jsonb)
returns jsonb language plpgsql as $$
declare
  v_is_customer boolean;
  v_name text;
begin
  select a."isCustomer" into v_is_customer from "Account" a
  where a.id = p_account_id and a."shopId" = p_shop_id;
  if v_is_customer is null then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    return jsonb_build_object('ok', false, 'code', 'bad_type');
  end if;

  if v_is_customer then
    delete from "CustomerItemControl" where "accountId" = p_account_id and "shopId" = p_shop_id;
  else
    delete from "DistributorItemControl" where "accountId" = p_account_id and "shopId" = p_shop_id;
  end if;

  for v_name in
    select distinct btrim(t.v) from jsonb_array_elements_text(p_items) as t(v)
    where btrim(t.v) <> ''
  loop
    if exists (select 1 from "Item" i where i."shopId" = p_shop_id and i.name = v_name) then
      if v_is_customer then
        insert into "CustomerItemControl" (id, "shopId", "accountId", "itemName", "createdAt")
        values (gen_random_uuid()::text, p_shop_id, p_account_id, v_name, now());
      else
        insert into "DistributorItemControl" (id, "shopId", "accountId", "itemName", "createdAt")
        values (gen_random_uuid()::text, p_shop_id, p_account_id, v_name, now());
      end if;
    end if;
  end loop;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function hb_account_items_list(p_shop_id text, p_account_id text)
returns table(item_name text) language sql stable as $$
  select c."itemName" from "CustomerItemControl" c
  where c."shopId" = p_shop_id and c."accountId" = p_account_id and c."itemName" is not null
  union
  select d."itemName" from "DistributorItemControl" d
  where d."shopId" = p_shop_id and d."accountId" = p_account_id and d."itemName" is not null
  order by 1;
$$;

-- ---------------------------------------------------------------------------
-- Change ID (legacy Change_ID): renames a key and cascades to dependent rows.
-- ---------------------------------------------------------------------------

create or replace function hb_change_id(p_shop_id text, p_kind text, p_old text, p_new text)
returns jsonb language plpgsql as $$
declare
  v_old text := btrim(coalesce(p_old, ''));
  v_new text := btrim(coalesce(p_new, ''));
  v_count integer;
  v_bill_id text;
begin
  if v_old = '' or v_new = '' then return jsonb_build_object('ok', false, 'code', 'name_required'); end if;
  if v_old = v_new then return jsonb_build_object('ok', false, 'code', 'same_value'); end if;

  if p_kind = 'account' then
    if exists (select 1 from "Account" a where a."shopId" = p_shop_id and upper(a.code) = upper(v_new)) then
      return jsonb_build_object('ok', false, 'code', 'duplicate');
    end if;
    update "Account" set code = upper(v_new), "updatedAt" = now()
    where "shopId" = p_shop_id and upper(code) = upper(v_old);
    get diagnostics v_count = row_count;

  elsif p_kind = 'bill' then
    if exists (select 1 from "Account" a where a.id = v_old and a."shopId" = p_shop_id) then
      return jsonb_build_object('ok', false, 'code', 'opening_document');
    end if;
    if exists (select 1 from "Bill" b where b."shopId" = p_shop_id and b."billNumber" = v_new) then
      return jsonb_build_object('ok', false, 'code', 'duplicate');
    end if;
    select b.id into v_bill_id from "Bill" b where b."shopId" = p_shop_id and b."billNumber" = v_old;
    if v_bill_id is null then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
    update "Bill" set "billNumber" = v_new, "updatedAt" = now() where id = v_bill_id;
    update "BillPaymentDetail" set "billNumber" = v_new where "billId" = v_bill_id and "shopId" = p_shop_id;
    v_count := 1;

  elsif p_kind = 'invoice' then
    if v_old !~ '^[0-9]+$' or v_new !~ '^[0-9]+$' or v_new::integer <= 0 then
      return jsonb_build_object('ok', false, 'code', 'bad_number');
    end if;
    if exists (select 1 from "Invoice" i where i."shopId" = p_shop_id and i."invoiceNumber" = v_new::integer) then
      return jsonb_build_object('ok', false, 'code', 'duplicate');
    end if;
    update "Invoice" set "invoiceNumber" = v_new::integer, "updatedAt" = now()
    where "shopId" = p_shop_id and "invoiceNumber" = v_old::integer and "invoiceNumber" > 0;
    get diagnostics v_count = row_count;
    update "PaymentDetail" set "invoiceNumber" = v_new::integer
    where "shopId" = p_shop_id and "invoiceNumber" = v_old::integer;

  elsif p_kind = 'item' then
    if exists (select 1 from "Item" i where i."shopId" = p_shop_id and i.name = v_new) then
      return jsonb_build_object('ok', false, 'code', 'duplicate');
    end if;
    update "Item" set name = v_new, "updatedAt" = now() where "shopId" = p_shop_id and name = v_old;
    get diagnostics v_count = row_count;
    if v_count > 0 then
      update "BillDetail" set "itemName" = v_new where "shopId" = p_shop_id and "itemName" = v_old;
      update "InvoiceDetail" set "itemName" = v_new where "shopId" = p_shop_id and "itemName" = v_old;
      update "CustomerItemControl" set "itemName" = v_new where "shopId" = p_shop_id and "itemName" = v_old;
      update "DistributorItemControl" set "itemName" = v_new where "shopId" = p_shop_id and "itemName" = v_old;
    end if;

  else
    return jsonb_build_object('ok', false, 'code', 'bad_type');
  end if;

  if v_count = 0 then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  return jsonb_build_object('ok', true, 'changed', v_count);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'code', 'duplicate');
end;
$$;

-- ---------------------------------------------------------------------------
-- Quick bill / quick invoice contact details (legacy QuickBill / QuickInvoice)
-- ---------------------------------------------------------------------------

create or replace function hb_quick_bill_save(
  p_shop_id text, p_bill_number text, p_name text, p_address text, p_phone text, p_email text
) returns jsonb language plpgsql as $$
declare
  v_number text := btrim(coalesce(p_bill_number, ''));
  v_id text;
begin
  if v_number = '' then return jsonb_build_object('ok', false, 'code', 'number_required'); end if;
  select q.id into v_id from "QuickBill" q where q."shopId" = p_shop_id and q."billNumber" = v_number limit 1;
  if v_id is null then
    insert into "QuickBill" (id, "shopId", "billNumber", "distributorName", address, phone, email, "updatedAt")
    values (gen_random_uuid()::text, p_shop_id, v_number, nullif(btrim(coalesce(p_name, '')), ''),
            nullif(btrim(coalesce(p_address, '')), ''), nullif(btrim(coalesce(p_phone, '')), ''),
            nullif(btrim(coalesce(p_email, '')), ''), now());
  else
    update "QuickBill" set "distributorName" = nullif(btrim(coalesce(p_name, '')), ''),
      address = nullif(btrim(coalesce(p_address, '')), ''), phone = nullif(btrim(coalesce(p_phone, '')), ''),
      email = nullif(btrim(coalesce(p_email, '')), ''), "updatedAt" = now()
    where id = v_id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function hb_quick_bill_get(p_shop_id text, p_bill_number text)
returns table(name text, address text, phone text, email text)
language sql stable as $$
  select q."distributorName", q.address, q.phone, q.email from "QuickBill" q
  where q."shopId" = p_shop_id and q."billNumber" = btrim(coalesce(p_bill_number, ''))
  limit 1;
$$;

create or replace function hb_quick_invoice_save(
  p_shop_id text, p_invoice_number integer, p_name text, p_address text, p_phone text, p_email text
) returns jsonb language plpgsql as $$
declare
  v_id text;
begin
  if p_invoice_number is null then return jsonb_build_object('ok', false, 'code', 'number_required'); end if;
  select q.id into v_id from "QuickInvoice" q where q."shopId" = p_shop_id and q."invoiceNumber" = p_invoice_number limit 1;
  if v_id is null then
    insert into "QuickInvoice" (id, "shopId", "invoiceNumber", "customerName", address, phone, email, "updatedAt")
    values (gen_random_uuid()::text, p_shop_id, p_invoice_number, nullif(btrim(coalesce(p_name, '')), ''),
            nullif(btrim(coalesce(p_address, '')), ''), nullif(btrim(coalesce(p_phone, '')), ''),
            nullif(btrim(coalesce(p_email, '')), ''), now());
  else
    update "QuickInvoice" set "customerName" = nullif(btrim(coalesce(p_name, '')), ''),
      address = nullif(btrim(coalesce(p_address, '')), ''), phone = nullif(btrim(coalesce(p_phone, '')), ''),
      email = nullif(btrim(coalesce(p_email, '')), ''), "updatedAt" = now()
    where id = v_id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function hb_quick_invoice_get(p_shop_id text, p_invoice_number integer)
returns table(name text, address text, phone text, email text)
language sql stable as $$
  select q."customerName", q.address, q.phone, q.email from "QuickInvoice" q
  where q."shopId" = p_shop_id and q."invoiceNumber" = p_invoice_number
  limit 1;
$$;
