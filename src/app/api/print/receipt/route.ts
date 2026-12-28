import { NextResponse } from"next/server";

import { accountDisplayName } from"@/lib/accounts";
import { requireAccess } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import { dateStr, escapeHtml, money, partyRows, printPage, shopHeader } from"@/lib/print";
import { whatsappLink } from"@/lib/share";
import {
 getAccount,
 getPayment,
 getPaymentDetails,
 getSettings,
 getShop,
 hasShopLogo,
} from"@/lib/procedures";
import { paymentMethodLabel } from"@/lib/validation";

/** Customer receipts and distributor payments, with the documents each one paid. */
export async function GET(request: Request) {
 const session = await requireAccess(MODULE.PAYMENTS, ACCESS.READ);
 const url = new URL(request.url);
 const id = url.searchParams.get("id");
 if (!id) return new NextResponse("Missing id", { status: 400 });
 const kind = url.searchParams.get("kind") ==="distributor" ?"distributor" :"customer";
 const thermal = url.searchParams.get("paper") === "thermal";

 const [shop, settings, payment, details, logo] = await Promise.all([
 getShop(session.shopId),
 getSettings(session.shopId),
 getPayment(session.shopId, kind, id),
 getPaymentDetails(session.shopId, kind, id),
 hasShopLogo(session.shopId),
 ]);
 if (!payment) return new NextResponse("Not found", { status: 404 });

 const account = await getAccount(session.shopId, payment.account_id);
 const name = account
 ? accountDisplayName({
 salutation: account.salutation,
 firstName: account.first_name,
 middleName: account.middle_name,
 lastName: account.last_name,
 parent: account.parent,
 })
 : payment.account_name;
 const title = kind ==="customer" ?"Receipt" :"Payment voucher";

 const rows = thermal
 ? details.map((line) => `<tr><td>${escapeHtml(line.doc_number)}</td><td class="right">${money(line.amount_paid)}</td><td class="right">${money(line.doc_balance)}</td></tr>`).join("")
 : details.map((line) => `<tr><td>${escapeHtml(line.doc_number)}</td><td>${dateStr(line.doc_date)}</td><td class="right">${money(line.amount_paid)}</td><td class="right">${money(line.doc_balance)}</td></tr>`).join("");

 const body = `
 ${shopHeader({
 name: shop?.name ??"MedStock",
 address: settings?.address,
 city: settings?.city,
 phone: settings?.phone,
 gstin: settings?.gst_tin_number,
 hasLogo: Boolean(logo),
 })}
 <h2>${title} ${escapeHtml(payment.receipt_no ??"")}</h2>
 <div class="meta">
 <div><span>Date:</span> ${dateStr(payment.payment_date)}</div>
 <div><span>${kind ==="customer" ?"Received from" :"Paid to"}:</span> <strong>${escapeHtml(name)}</strong></div>
 ${partyRows(account)}
 ${account?.gst_tin_number ? `<div><span>GSTIN:</span> ${escapeHtml(account.gst_tin_number)}</div>` :""}
 <div><span>Method:</span> ${escapeHtml(paymentMethodLabel[payment.pay_method] ?? String(payment.pay_method))}</div>
 ${payment.memo ? `<div><span>Memo:</span> ${escapeHtml(payment.memo)}</div>` :""}
 </div>
 ${
 rows
 ? `<table><thead><tr><th>Document</th>${thermal ? "" : "<th>Date</th>"}<th class="right">Applied</th><th class="right">Balance after</th></tr></thead><tbody>${rows}</tbody></table>`
 : '<p class="muted">No documents were paid by this entry.</p>'
 }
 <div class="totals">
 <div class="grand"><span>Amount</span><span>${money(payment.amount)}</span></div>
 <div><span>Applied to documents</span><span>${money(payment.allocated)}</span></div>
 <div><span>Kept as ${kind ==="customer" ?"retainer" :"credit"}</span><span>${money(payment.unused)}</span></div>
 </div>`;

 const shopName = shop?.name ?? "MedStock";
 const message = `${title} ${payment.receipt_no ?? ""} from ${shopName} dated ${dateStr(payment.payment_date)}: amount ${money(payment.amount)}.`;
 const toolbarExtra = [
  `<a href="/api/print/receipt?id=${escapeHtml(encodeURIComponent(id!))}&kind=${kind}&paper=${thermal ? "a4" : "thermal"}">${thermal ? "A4 layout" : "80 mm receipt"}</a>`,
  `<a href="${escapeHtml(whatsappLink(account?.mobile || account?.phone, message))}" target="_blank" rel="noreferrer">WhatsApp</a>`,
 ].join("");
 return new NextResponse(printPage(title, body, { paper: thermal ? "thermal" : "a4", toolbarExtra }), {
 headers: {"content-type":"text/html; charset=utf-8" },
 });
}
