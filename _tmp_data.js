const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const gs = await p.$queryRawUnsafe('select "paramName","paramValue" from "GlobalSetting" order by "paramName"');
  console.log('global:', JSON.stringify(gs));
  const ss = await p.$queryRawUnsafe('select "settingName","rememberUserName" from "ShopSettings"');
  console.log('shopsettings:', JSON.stringify(ss));
  const stock = await p.$queryRawUnsafe('select i.name, s.batch, s.qty::float as qty, s."expDate", s.mrp::float as mrp, s.units from "ItemStock" s join "Item" i on i.id=s."itemId" order by i.name, s.batch');
  console.log('stock:', JSON.stringify(stock));
  const invoices = await p.$queryRawUnsafe('select "invoiceNumber","accountId","invoiceAmount"::float as amt, balance::float as bal from "Invoice" limit 5');
  console.log('invoices:', JSON.stringify(invoices));
  const bills = await p.$queryRawUnsafe('select "billNumber","accountId","billAmount"::float as amt, balance::float as bal from "Bill" limit 5');
  console.log('bills:', JSON.stringify(bills));
  await p.$disconnect();
})().catch(e=>{console.error(e.message); process.exit(1);});
