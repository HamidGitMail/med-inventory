-- Cheap logo existence check for print headers: avoids loading the image bytes.
create or replace function hb_shop_logo_exists(p_shop_id text)
returns boolean
language sql stable as $$
  select (select s.logo is not null from "Shop" s where s.id = p_shop_id);
$$;

-- Foreign-key lookups used by payment allocation, contact joins and account addresses.
create index if not exists "Address_shopId_entityId_idx" on "Address" ("shopId", "entityId");
create index if not exists "ContactCommunication_addressId_idx" on "ContactCommunication" ("addressId");
create index if not exists "PaymentDetail_invoiceId_idx" on "PaymentDetail" ("invoiceId");
create index if not exists "BillPaymentDetail_billId_idx" on "BillPaymentDetail" ("billId");
