import { NextResponse } from"next/server";

import { lineDiscountPct } from "@/lib/line-pricing";
import { accountDisplayName } from"@/lib/accounts";
import { requireAccess } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import { dateStr, escapeHtml, money, partyRows, printPage, shopHeader } from"@/lib/print";
import { getAccount, getBill, getBillDetails, getLabelMap, getQuickBill, getSettings, getShop, hasShopLogo } from"@/lib/procedures";
import { whatsappLink } from"@/lib/share";

const dashMoney = (value: unknown) => (value === null || value === undefined || value ==="" ?"—" : money(value));

export async function GET(request: Request) {
 const session = await requireAccess(MODULE.BILLS, ACCESS.READ);
 const url = new URL(request.url);
 const id = url.searchParams.get("id");
 if (!id) return new NextResponse("Missing id", { status: 400 });
 const thermal = url.searchParams.get("paper") ==="thermal";

 const [shop, settings, bill, logo, cl] = await Promise.all([
 getShop(session.shopId),
 getSettings(session.shopId),
 getBill(session.shopId, id),
 hasShopLogo(session.shopId),
 getLabelMap(session.shopId),
 ]);
 if (!bill) return new NextResponse("Not found", { status: 404 });

 const [details, account, quick] = await Promise.all([
 getBillDetails(session.shopId, id),
 getAccount(session.shopId, bill.account_id),
 getQuickBill(session.shopId, bill.bill_number),
 ]);
 const name = account
 ? accountDisplayName({
 salutation: account.salutation,
 firstName: account.first_name,
 middleName: account.middle_name,
 lastName: account.last_name,
 parent: account.parent,
 })
 : bill.account_id;
 const shopName = shop?.name ??"HissaabBook";

 const head = thermal
 ? `<tr><th>${escapeHtml(cl.ITEM)}</th><th class="right">Qty</th><th class="right">Rate</th><th class="right">Amount</th></tr>`
 : `<tr><th>${escapeHtml(cl.ITEM)}</th><th>${escapeHtml(cl.CODE)}</th><th>Expiry</th><th>${escapeHtml(cl.HSNCODE)}</th><th class="right">Qty</th><th class="right">MRP</th><th class="right">Rate</th><th class="right">Disc%</th><th class="right">GST%</th><th class="right">CGST</th><th class="right">SGST</th><th class="right">IGST</th><th class="right">Amount</th></tr>`;

 const lines = thermal
 ? details
 .map(
 (l) =>
 `<tr><td>${escapeHtml(l.item_name ??"")}${l.batch ? ` <span class="muted">${escapeHtml(l.batch)}</span>` :""}</td><td class="right">${Number(l.qty ?? 0)}</td><td class="right">${dashMoney(l.rate ?? l.mrp)}</td><td class="right">${money(l.amount)}</td></tr>`
 )
 .join("")
 : details
 .map(
 (l) =>
 `<tr><td>${escapeHtml(l.item_name ??"")}${l.pack ? ` <span class="muted">(${escapeHtml(l.pack)})</span>` :""}</td><td>${escapeHtml(l.batch ??"—")}</td><td>${dateStr(l.exp_date)}</td><td>${escapeHtml(l.hsn_code ??"")}</td><td class="right">${Number(l.qty ?? 0)}</td><td class="right">${dashMoney(l.mrp)}</td><td class="right">${dashMoney(l.rate)}</td><td class="right">${lineDiscountPct(l.mrp, l.rate, l.discount)}</td><td class="right">${Number(l.vat ?? 0)}</td><td class="right">${dashMoney(l.cgstAmount)}</td><td class="right">${dashMoney(l.sgstAmount)}</td><td class="right">${dashMoney(l.igstAmount)}</td><td class="right">${money(l.amount)}</td></tr>`
 )
 .join("");

 const body = `
 ${shopHeader({
 name: shopName,
 address: settings?.address,
 city: settings?.city,
 phone: settings?.phone,
 gstin: settings?.gst_tin_number,
 hasLogo: Boolean(logo),
 })}
 <h2>Bill ${escapeHtml(bill.bill_number)}</h2>
 <div class="meta">
 <div><span>Date:</span> ${dateStr(bill.bill_date)}</div>
 <div><span>Distributor:</span> <strong>${escapeHtml(name)}</strong></div>
 ${account?.gst_tin_number ? `<div><span>GSTIN:</span> ${escapeHtml(account.gst_tin_number)}</div>` :""}
 ${partyRows(account, quick)}
 ${bill.client ? `<div><span>Client:</span> ${escapeHtml(bill.client)}</div>` :""}
 ${bill.memo ? `<div><span>Memo:</span> ${escapeHtml(bill.memo)}</div>` :""}
 </div>
 <table><thead>${head}</thead><tbody>${lines}</tbody></table>
 <div class="totals">
 <div><span>Subtotal</span><span>${money(bill.total_amount)}</span></div>
 ${Number(bill.totalCgst ?? 0) > 0 ? `<div><span>CGST</span><span>${money(bill.totalCgst)}</span></div>` :""}
 ${Number(bill.totalSgst ?? 0) > 0 ? `<div><span>SGST</span><span>${money(bill.totalSgst)}</span></div>` :""}
 ${Number(bill.totalIgst ?? 0) > 0 ? `<div><span>IGST</span><span>${money(bill.totalIgst)}</span></div>` :""}
 <div><span>GST</span><span>${money(bill.vat_amount)}</span></div>
 <div><span>Discount</span><span>- ${money(bill.discount_amount)}</span></div>
 <div class="grand"><span>Total</span><span>${money(bill.bill_amount)}</span></div>
 <div><span>Paid</span><span>${money(Number(bill.bill_amount) - Number(bill.balance))}</span></div>
 <div><span>Balance</span><span>${money(bill.balance)}</span></div>
 </div>
 ${shop?.greeting ? `<p class="footer">${escapeHtml(shop.greeting)}</p>` :""}`;

 const message = `Bill ${bill.bill_number} from ${shopName} dated ${dateStr(bill.bill_date)}: total ${money(bill.bill_amount)}, balance due ${money(bill.balance)}.`;
 const toolbarExtra = [
 `<a href="/api/print/bill?id=${escapeHtml(encodeURIComponent(id))}&paper=${thermal ?"a4" :"thermal"}">${thermal ?"A4 layout" :"80 mm receipt"}</a>`,
 `<a href="${escapeHtml(whatsappLink(quick?.phone || account?.mobile || account?.phone, message))}" target="_blank" rel="noreferrer">WhatsApp</a>`,
 ].join("");

 return new NextResponse(
 printPage(`Bill ${bill.bill_number}`, body, { paper: thermal ?"thermal" :"a4", toolbarExtra }),
 { headers: {"content-type":"text/html; charset=utf-8" } }
 );
}
