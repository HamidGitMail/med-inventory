import { NextResponse } from"next/server";

import { lineDiscountPct } from "@/lib/line-pricing";
import { accountDisplayName } from"@/lib/accounts";
import { requireAccess } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import { dateStr, escapeHtml, money, partyRows, printPage, shopHeader } from"@/lib/print";
import { getAccount, getInvoice, getInvoiceDetails, getLabelMap, getQuickInvoice, getSettings, getShop, hasShopLogo } from"@/lib/procedures";
import { whatsappLink } from"@/lib/share";
import { invoiceTypeLabel } from"@/lib/validation";

const dashMoney = (value: unknown) => (value === null || value === undefined || value ==="" ?"—" : money(value));

export async function GET(request: Request) {
 const session = await requireAccess(MODULE.INVOICES, ACCESS.READ);
 const url = new URL(request.url);
 const id = url.searchParams.get("id");
 if (!id) return new NextResponse("Missing id", { status: 400 });
 const thermal = url.searchParams.get("paper") ==="thermal";

 const [shop, settings, invoice, logo, cl] = await Promise.all([
 getShop(session.shopId),
 getSettings(session.shopId),
 getInvoice(session.shopId, id),
 hasShopLogo(session.shopId),
 getLabelMap(session.shopId),
 ]);
 if (!invoice) return new NextResponse("Not found", { status: 404 });

 const [details, account, quick] = await Promise.all([
 getInvoiceDetails(session.shopId, id),
 getAccount(session.shopId, invoice.account_id),
 getQuickInvoice(session.shopId, invoice.invoice_number),
 ]);
 const name = account
 ? accountDisplayName({
 salutation: account.salutation,
 firstName: account.first_name,
 middleName: account.middle_name,
 lastName: account.last_name,
 parent: account.parent,
 })
 : invoice.account_id;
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
 <h2>Invoice ${escapeHtml(String(invoice.invoice_number))}</h2>
 <div class="meta">
 <div><span>Date:</span> ${dateStr(invoice.invoice_date)}</div>
 <div><span>Customer:</span> <strong>${escapeHtml(name)}</strong></div>
 ${account?.gst_tin_number ? `<div><span>GSTIN:</span> ${escapeHtml(account.gst_tin_number)}</div>` :""}
 ${partyRows(account, quick)}
 <div><span>Type:</span> ${escapeHtml(invoiceTypeLabel[invoice.invoice_type] ?? String(invoice.invoice_type))}</div>
 ${invoice.client ? `<div><span>Client:</span> ${escapeHtml(invoice.client)}</div>` :""}
 ${invoice.memo ? `<div><span>Memo:</span> ${escapeHtml(invoice.memo)}</div>` :""}
 </div>
 <table><thead>${head}</thead><tbody>${lines}</tbody></table>
 <div class="totals">
 <div><span>Subtotal</span><span>${money(invoice.total_amount)}</span></div>
 ${Number(invoice.totalCgst ?? 0) > 0 ? `<div><span>CGST</span><span>${money(invoice.totalCgst)}</span></div>` :""}
 ${Number(invoice.totalSgst ?? 0) > 0 ? `<div><span>SGST</span><span>${money(invoice.totalSgst)}</span></div>` :""}
 ${Number(invoice.totalIgst ?? 0) > 0 ? `<div><span>IGST</span><span>${money(invoice.totalIgst)}</span></div>` :""}
 <div><span>GST</span><span>${money(invoice.vat_amount)}</span></div>
 <div><span>Discount</span><span>- ${money(invoice.discount_amount)}</span></div>
 <div class="grand"><span>Total</span><span>${money(invoice.invoice_amount)}</span></div>
 <div><span>Paid</span><span>${money(Number(invoice.invoice_amount) - Number(invoice.balance))}</span></div>
 <div><span>Balance</span><span>${money(invoice.balance)}</span></div>
 </div>
 ${shop?.greeting ? `<p class="footer">${escapeHtml(shop.greeting)}</p>` :""}`;

 const message = `Invoice ${invoice.invoice_number} from ${shopName} dated ${dateStr(invoice.invoice_date)}: total ${money(invoice.invoice_amount)}, balance due ${money(invoice.balance)}. Thank you.`;
 const toolbarExtra = [
 `<a href="/api/print/invoice?id=${escapeHtml(encodeURIComponent(id))}&paper=${thermal ?"a4" :"thermal"}">${thermal ?"A4 layout" :"80 mm receipt"}</a>`,
 `<a href="${escapeHtml(whatsappLink(quick?.phone || account?.mobile || account?.phone, message))}" target="_blank" rel="noreferrer">WhatsApp</a>`,
 ].join("");

 return new NextResponse(
 printPage(`Invoice ${invoice.invoice_number}`, body, { paper: thermal ?"thermal" :"a4", toolbarExtra }),
 { headers: {"content-type":"text/html; charset=utf-8" } }
 );
}
