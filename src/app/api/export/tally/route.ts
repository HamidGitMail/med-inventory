import { NextResponse } from"next/server";

import { requireAccess } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import { dayBook, getSettings } from"@/lib/procedures";
import { escapeHtml } from"@/lib/print";

const dateParam = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const tallyDate = (d: string) => d.replace(/-/g,"");

export async function GET(request: Request) {
 const url = new URL(request.url);
 const session = await requireAccess(MODULE.REPORTS, ACCESS.READ);
 const from = dateParam(url.searchParams.get("from"));
 const to = dateParam(url.searchParams.get("to"));
 if (!from || !to) return NextResponse.json({ error:"from and to date params required" }, { status: 400 });

 const [days, settings] = await Promise.all([
   dayBook(session.shopId, from, to),
   getSettings(session.shopId),
 ]);

 const companyName = escapeHtml(settings?.name ??"HissaabBook Shop");

 let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<ENVELOPE>\n<HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>\n<BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${companyName}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC><REQUESTDATA>\n`;

 for (const day of days) {
   const date = tallyDate(String(day.entry_date).slice(0, 10));
   const receipts = Number(day.receipts ?? 0);
   const payments = Number(day.payments ?? 0);
   const expenses = Number(day.expenses ?? 0);

   if (receipts > 0) {
     xml += voucher("Receipt", date, "Cash", "Sales Account", receipts);
   }
   if (payments > 0) {
     xml += voucher("Payment", date, "Purchase Account", "Cash", payments);
   }
   if (expenses > 0) {
     xml += voucher("Payment", date, "Indirect Expenses", "Cash", expenses);
   }
 }

 xml += `</REQUESTDATA></IMPORTDATA></BODY>\n</ENVELOPE>`;

 return new NextResponse(xml, {
   headers: {
     "Content-Type":"application/xml",
     "Content-Disposition":`attachment; filename="Tally_${from}_${to}.xml"`,
   },
 });
}

function voucher(type: string, date: string, dr: string, cr: string, amt: number) {
 return `<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER VCHTYPE="${type}" ACTION="Create"><DATE>${date}</DATE><VOUCHERTYPENAME>${type}</VOUCHERTYPENAME><ALLLEDGERENTRIES.LIST><LEDGERNAME>${dr}</LEDGERNAME><ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE><AMOUNT>-${amt.toFixed(2)}</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>${cr}</LEDGERNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><AMOUNT>${amt.toFixed(2)}</AMOUNT></ALLLEDGERENTRIES.LIST></VOUCHER></TALLYMESSAGE>\n`;
}
