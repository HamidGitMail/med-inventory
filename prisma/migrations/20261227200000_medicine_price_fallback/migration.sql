-- hb_item_defaults_lookup: fall back to Medicine.price when no shop-level price exists
create or replace function hb_item_defaults_lookup(p_shop_id text, p_item_name text, p_batch text)
returns table(
  default_rate numeric, default_mrp numeric, bill_discount numeric,
  bill_vat numeric, invoice_discount numeric, invoice_markup numeric
) language plpgsql stable as $$
declare
  v_row record;
  v_med_price numeric;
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

  -- Fall back to Medicine catalog price when no shop-level MRP/rate exists
  if coalesce(v_row."defaultMrp", 0) = 0 and coalesce(v_row."defaultRate", 0) = 0 then
    select med.price into v_med_price
    from "Medicine" med
    where lower(med.name) = lower(btrim(coalesce(p_item_name, '')))
      and med.price is not null and med.price > 0
    limit 1;
  end if;

  select
    max(case when g."paramName" = 'BillDiscount' then nullif(g."paramValue", '')::numeric end),
    max(case when g."paramName" = 'BillVat' then nullif(g."paramValue", '')::numeric end),
    max(case when g."paramName" = 'InvoiceDiscount' then nullif(g."paramValue", '')::numeric end),
    max(case when g."paramName" = 'InvoiceMarkup' then nullif(g."paramValue", '')::numeric end)
  into v_bill_discount, v_bill_vat, v_inv_discount, v_inv_markup
  from "GlobalSetting" g
  where g."shopId" = p_shop_id;

  return query select
    coalesce(v_row."defaultRate", v_med_price),
    coalesce(v_row."defaultMrp", v_med_price),
    coalesce(nullif(v_row."billDiscount", 0), v_bill_discount, 0),
    coalesce(nullif(v_row."billVat", 0), v_bill_vat, 0),
    coalesce(nullif(v_row."invoiceDiscount", 0), v_inv_discount, 0),
    coalesce(nullif(v_row."invoiceMarkup", 0), v_inv_markup, 0);
end;
$$;
