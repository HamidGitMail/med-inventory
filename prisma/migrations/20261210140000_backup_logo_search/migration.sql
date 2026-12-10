-- In-app backup and restore for one shop (users and the shop profile are kept),
-- shop logo storage, and a global search across accounts, items and documents.

create or replace function hb_shop_backup(p_shop_id text)
returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'format', 'hissaabbook-backup',
    'version', 2,
    'shopId', p_shop_id,
    'createdAt', now(),
    'tables', jsonb_build_object(
      'Group', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "Group" t where t."shopId" = p_shop_id),
      'GroupDetail', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "GroupDetail" t where t."shopId" = p_shop_id),
      'Item', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "Item" t where t."shopId" = p_shop_id),
      'ItemStock', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "ItemStock" t where t."shopId" = p_shop_id),
      'ItemPriceTax', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "ItemPriceTax" t where t."shopId" = p_shop_id),
      'Account', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "Account" t where t."shopId" = p_shop_id),
      'Address', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "Address" t where t."shopId" = p_shop_id),
      'ContactCommunication', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "ContactCommunication" t where t."shopId" = p_shop_id),
      'Invoice', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "Invoice" t where t."shopId" = p_shop_id),
      'InvoiceDetail', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "InvoiceDetail" t where t."shopId" = p_shop_id),
      'Bill', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "Bill" t where t."shopId" = p_shop_id),
      'BillDetail', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "BillDetail" t where t."shopId" = p_shop_id),
      'Payment', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "Payment" t where t."shopId" = p_shop_id),
      'PaymentDetail', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "PaymentDetail" t where t."shopId" = p_shop_id),
      'BillPayment', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "BillPayment" t where t."shopId" = p_shop_id),
      'BillPaymentDetail', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "BillPaymentDetail" t where t."shopId" = p_shop_id),
      'CustomerCreditNote', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "CustomerCreditNote" t where t."shopId" = p_shop_id),
      'CustomerCreditNoteDetail', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "CustomerCreditNoteDetail" t where t."shopId" = p_shop_id),
      'DistributorCreditNote', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "DistributorCreditNote" t where t."shopId" = p_shop_id),
      'DistributorCreditNoteDetail', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "DistributorCreditNoteDetail" t where t."shopId" = p_shop_id),
      'CustomerItemControl', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "CustomerItemControl" t where t."shopId" = p_shop_id),
      'DistributorItemControl', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "DistributorItemControl" t where t."shopId" = p_shop_id),
      'StoreReconciliation', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "StoreReconciliation" t where t."shopId" = p_shop_id),
      'ExpenseCode', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "ExpenseCode" t where t."shopId" = p_shop_id),
      'ExpenseLog', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "ExpenseLog" t where t."shopId" = p_shop_id),
      'CustomLabel', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "CustomLabel" t where t."shopId" = p_shop_id),
      'GlobalSetting', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "GlobalSetting" t where t."shopId" = p_shop_id),
      'QuickBill', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "QuickBill" t where t."shopId" = p_shop_id),
      'QuickInvoice', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "QuickInvoice" t where t."shopId" = p_shop_id),
      'QuickCustomerNote', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "QuickCustomerNote" t where t."shopId" = p_shop_id),
      'QuickDistributorNote', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from "QuickDistributorNote" t where t."shopId" = p_shop_id)
    )
  );
$$;

create or replace function hb_shop_restore(p_shop_id text, p_data jsonb)
returns jsonb
language plpgsql
as $$
begin
  if p_data->>'format' is distinct from 'hissaabbook-backup' or p_data->>'shopId' is distinct from p_shop_id then
    return jsonb_build_object('ok', false, 'code', 'bad_backup');
  end if;

  delete from "PaymentDetail" where "shopId" = p_shop_id;
  delete from "BillPaymentDetail" where "shopId" = p_shop_id;
  delete from "InvoiceDetail" where "shopId" = p_shop_id;
  delete from "BillDetail" where "shopId" = p_shop_id;
  delete from "CustomerCreditNoteDetail" where "shopId" = p_shop_id;
  delete from "DistributorCreditNoteDetail" where "shopId" = p_shop_id;
  delete from "Payment" where "shopId" = p_shop_id;
  delete from "BillPayment" where "shopId" = p_shop_id;
  delete from "Invoice" where "shopId" = p_shop_id;
  delete from "Bill" where "shopId" = p_shop_id;
  delete from "CustomerCreditNote" where "shopId" = p_shop_id;
  delete from "DistributorCreditNote" where "shopId" = p_shop_id;
  delete from "CustomerItemControl" where "shopId" = p_shop_id;
  delete from "DistributorItemControl" where "shopId" = p_shop_id;
  delete from "StoreReconciliation" where "shopId" = p_shop_id;
  delete from "ItemStock" where "shopId" = p_shop_id;
  delete from "ItemPriceTax" where "shopId" = p_shop_id;
  delete from "ExpenseLog" where "shopId" = p_shop_id;
  delete from "ExpenseCode" where "shopId" = p_shop_id;
  delete from "ContactCommunication" where "shopId" = p_shop_id;
  delete from "Address" where "shopId" = p_shop_id;
  delete from "Account" where "shopId" = p_shop_id;
  delete from "GroupDetail" where "shopId" = p_shop_id;
  delete from "Item" where "shopId" = p_shop_id;
  delete from "Group" where "shopId" = p_shop_id;
  delete from "CustomLabel" where "shopId" = p_shop_id;
  delete from "GlobalSetting" where "shopId" = p_shop_id;
  delete from "QuickBill" where "shopId" = p_shop_id;
  delete from "QuickInvoice" where "shopId" = p_shop_id;
  delete from "QuickCustomerNote" where "shopId" = p_shop_id;
  delete from "QuickDistributorNote" where "shopId" = p_shop_id;

  insert into "Group" select * from jsonb_populate_recordset(null::"Group", p_data->'tables'->'Group');
  insert into "GroupDetail" select * from jsonb_populate_recordset(null::"GroupDetail", p_data->'tables'->'GroupDetail');
  insert into "Item" select * from jsonb_populate_recordset(null::"Item", p_data->'tables'->'Item');
  insert into "ItemStock" select * from jsonb_populate_recordset(null::"ItemStock", p_data->'tables'->'ItemStock');
  insert into "ItemPriceTax" select * from jsonb_populate_recordset(null::"ItemPriceTax", p_data->'tables'->'ItemPriceTax');
  insert into "Account" select * from jsonb_populate_recordset(null::"Account", p_data->'tables'->'Account');
  insert into "Address" select * from jsonb_populate_recordset(null::"Address", p_data->'tables'->'Address');
  insert into "ContactCommunication" select * from jsonb_populate_recordset(null::"ContactCommunication", p_data->'tables'->'ContactCommunication');
  insert into "Invoice" select * from jsonb_populate_recordset(null::"Invoice", p_data->'tables'->'Invoice');
  insert into "InvoiceDetail" select * from jsonb_populate_recordset(null::"InvoiceDetail", p_data->'tables'->'InvoiceDetail');
  insert into "Bill" select * from jsonb_populate_recordset(null::"Bill", p_data->'tables'->'Bill');
  insert into "BillDetail" select * from jsonb_populate_recordset(null::"BillDetail", p_data->'tables'->'BillDetail');
  insert into "Payment" select * from jsonb_populate_recordset(null::"Payment", p_data->'tables'->'Payment');
  insert into "PaymentDetail" select * from jsonb_populate_recordset(null::"PaymentDetail", p_data->'tables'->'PaymentDetail');
  insert into "BillPayment" select * from jsonb_populate_recordset(null::"BillPayment", p_data->'tables'->'BillPayment');
  insert into "BillPaymentDetail" select * from jsonb_populate_recordset(null::"BillPaymentDetail", p_data->'tables'->'BillPaymentDetail');
  insert into "CustomerCreditNote" select * from jsonb_populate_recordset(null::"CustomerCreditNote", p_data->'tables'->'CustomerCreditNote');
  insert into "CustomerCreditNoteDetail" select * from jsonb_populate_recordset(null::"CustomerCreditNoteDetail", p_data->'tables'->'CustomerCreditNoteDetail');
  insert into "DistributorCreditNote" select * from jsonb_populate_recordset(null::"DistributorCreditNote", p_data->'tables'->'DistributorCreditNote');
  insert into "DistributorCreditNoteDetail" select * from jsonb_populate_recordset(null::"DistributorCreditNoteDetail", p_data->'tables'->'DistributorCreditNoteDetail');
  insert into "CustomerItemControl" select * from jsonb_populate_recordset(null::"CustomerItemControl", p_data->'tables'->'CustomerItemControl');
  insert into "DistributorItemControl" select * from jsonb_populate_recordset(null::"DistributorItemControl", p_data->'tables'->'DistributorItemControl');
  insert into "StoreReconciliation" select * from jsonb_populate_recordset(null::"StoreReconciliation", p_data->'tables'->'StoreReconciliation');
  insert into "ExpenseCode" select * from jsonb_populate_recordset(null::"ExpenseCode", p_data->'tables'->'ExpenseCode');
  insert into "ExpenseLog" select * from jsonb_populate_recordset(null::"ExpenseLog", p_data->'tables'->'ExpenseLog');
  insert into "CustomLabel" select * from jsonb_populate_recordset(null::"CustomLabel", p_data->'tables'->'CustomLabel');
  insert into "GlobalSetting" select * from jsonb_populate_recordset(null::"GlobalSetting", p_data->'tables'->'GlobalSetting');
  insert into "QuickBill" select * from jsonb_populate_recordset(null::"QuickBill", p_data->'tables'->'QuickBill');
  insert into "QuickInvoice" select * from jsonb_populate_recordset(null::"QuickInvoice", p_data->'tables'->'QuickInvoice');
  insert into "QuickCustomerNote" select * from jsonb_populate_recordset(null::"QuickCustomerNote", p_data->'tables'->'QuickCustomerNote');
  insert into "QuickDistributorNote" select * from jsonb_populate_recordset(null::"QuickDistributorNote", p_data->'tables'->'QuickDistributorNote');

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function hb_shop_logo_save(p_shop_id text, p_logo bytea)
returns jsonb
language plpgsql
as $$
begin
  update "Shop" set logo = p_logo, "updatedAt" = now() where id = p_shop_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function hb_shop_logo_get(p_shop_id text)
returns bytea
language sql stable as $$
  select s.logo from "Shop" s where s.id = p_shop_id;
$$;

create or replace function hb_global_search(p_shop_id text, p_query text)
returns table (kind text, id text, label text, detail text)
language sql stable as $$
  select * from (
    select 'account'::text as kind, a.id,
           a.code || ' · ' || coalesce(nullif(btrim(concat_ws(' ', a."firstName", a."lastName")), ''), a.parent, a.code) as label,
           coalesce(cc.mobile, cc.phone, '') as detail
    from "Account" a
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
    where a."shopId" = p_shop_id
      and (a.code ilike '%' || p_query || '%'
        or coalesce(a."firstName", '') ilike '%' || p_query || '%'
        or coalesce(a."lastName", '') ilike '%' || p_query || '%'
        or coalesce(a.parent, '') ilike '%' || p_query || '%'
        or coalesce(cc.mobile, '') ilike '%' || p_query || '%'
        or coalesce(cc.phone, '') ilike '%' || p_query || '%')
    union all
    select 'item', i.id, i.name, concat_ws(' · ', nullif(i.barcode, ''), nullif(i.pack, ''))
    from "Item" i
    where i."shopId" = p_shop_id
      and (i.name ilike '%' || p_query || '%'
        or coalesce(i.barcode, '') ilike '%' || p_query || '%'
        or coalesce(i.manufacturer, '') ilike '%' || p_query || '%')
    union all
    select 'invoice', v.id, 'Invoice #' || v."invoiceNumber", coalesce(v.client, a.code)
    from "Invoice" v
    join "Account" a on a.id = v."accountId" and a."shopId" = v."shopId"
    where v."shopId" = p_shop_id
      and (v."invoiceNumber"::text ilike '%' || p_query || '%'
        or coalesce(v.client, '') ilike '%' || p_query || '%'
        or a.code ilike '%' || p_query || '%')
    union all
    select 'bill', b.id, 'Bill ' || b."billNumber", coalesce(b.client, a.code)
    from "Bill" b
    join "Account" a on a.id = b."accountId" and a."shopId" = b."shopId"
    where b."shopId" = p_shop_id
      and (b."billNumber" ilike '%' || p_query || '%'
        or coalesce(b.client, '') ilike '%' || p_query || '%'
        or a.code ilike '%' || p_query || '%')
  ) s
  limit 60;
$$;
