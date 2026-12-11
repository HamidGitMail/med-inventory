-- The Global tab's defaults, stored for every shop. A missing row already behaved as its default (the stock rules
-- read NegativeStock and AllowExpiredSale as "1" only when set), so this changes no behaviour: it makes the values
-- visible on the settings screen and queryable. Existing rows are left untouched.
insert into "GlobalSetting" (id, "shopId", "paramName", "paramValue", "tabName", "updatedAt")
select gen_random_uuid()::text, s.id, d.name, d.val, 'General', now()
from "Shop" s
cross join (values
  ('BillVAT', '0.0000'),
  ('BillDiscount', '0.0000'),
  ('InvoiceDiscount', '0.0000'),
  ('InvoiceMarkup', '0.0000'),
  ('SellQty', '1'),
  ('ReceiveQty', '1'),
  ('ExpiryAlertBefore', '30'),
  ('LowStockAlert', '0'),
  ('NegativeStock', '0'),
  ('DirectPrint', '0'),
  ('HideRate', '0'),
  ('FetchCIC', '0'),
  ('AllowExpiredSale', '0'),
  ('FetchDIC', '0')
) as d(name, val)
on conflict ("shopId", "paramName") do nothing;
