import { NextResponse } from"next/server";

import { accountDisplayName } from"@/lib/accounts";
import { requireAccess } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import { dateStr, escapeHtml, money, partyRows, printPage, shopHeader } from"@/lib/print";
import {
 getAccount,
 getAccountBalances,
 getAccountStatement,
 getSettings,
 getShop,
 hasShopLogo,
} from"@/lib/procedures";
import { mailtoLink, whatsappLink } from"@/lib/share";
import { paymentMethodLabel } from"@/lib/validation";

export async function GET(request: Request) {
 const session = await requireAccess(MODULE.ACCOUNTS, ACCESS.READ);
 const url = new URL(request.url);
 const id = url.searchParams.get("id");
 if (!id) return new NextResponse("Missing id", { status: 400 });
 const thermal = url.searchParams.get("paper") === "thermal";

 const [shop, settings, account, balances, rows, logo] = await Promise.all([
 getShop(session.shopId),
 getSettings(session.shopId),
 getAccount(session.shopId, id),
 getAccountBalances(session.shopId, id),
 getAccountStatement(session.shopId, id),
 hasShopLogo(session.shopId),
 ]);
 if (!account) return new NextResponse("Not found", { status: 404 });

 const customer = Boolean(account.is_customer);
 const name = accountDisplayName({
 salutation: account.salutation,
 firstName: account.first_name,
 middleName: account.middle_name,
 lastName: account.last_name,
 parent: account.parent,
 });
 const shopName = shop?.name ??"MedStock";
 const balanceDue = Number(balances?.balance ?? 0);
 const held = customer ? Number(balances?.retainer_available ?? 0) : Number(balances?.credit_available ?? 0);

 const lines = rows
 .map((row) => {
 const entry =
 row.entry_kind ==="opening"
 ? customer
 ?"Opening retainer"
 :"Opening credit"
 : row.entry_kind ==="document"
 ? customer
 ?"Invoice"
 :"Bill"
 : row.entry_kind ==="credit_note"
 ?"Credit note"
 : customer
 ?"Receipt"
 :"Payment";
 const status =
 row.entry_kind ==="document"
 ? row.paid
 ?"Paid"
 : `Open ${money(row.doc_balance)}`
 : row.entry_kind ==="credit_note"
 ? row.paid
 ?"Settled"
 :"Open"
 : row.entry_kind ==="opening"
 ?"Carried forward"
 : Number(row.unused) > 0
 ? `Unused ${money(row.unused)}`
 :"";
 const method = row.entry_kind ==="payment" && row.pay_method ? paymentMethodLabel[Number(row.pay_method)] ??"" :"";
 return thermal
  ? `<tr><td>${dateStr(row.entry_date)}</td><td>${escapeHtml(entry)}</td><td class="right">${money(row.amount)}</td><td>${escapeHtml(status)}</td></tr>`
  : `<tr><td>${dateStr(row.entry_date)}</td><td>${escapeHtml(entry)}</td><td>${escapeHtml(row.reference ??"")}</td><td>${escapeHtml(method)}</td><td class="right">${money(row.amount)}</td><td>${escapeHtml(status)}</td></tr>`;
 })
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
 <h2>Account statement</h2>
 <div class="meta">
 <div><span>Account:</span> <strong>${escapeHtml(name)}</strong> (${escapeHtml(account.code)})</div>
 <div><span>Type:</span> ${customer ?"Customer" :"Distributor"}</div>
 ${account.gst_tin_number ? `<div><span>GSTIN:</span> ${escapeHtml(account.gst_tin_number)}</div>` :""}
 ${partyRows(account)}
 <div><span>Balance due:</span> <strong>${money(balanceDue)}</strong></div>
 <div><span>${customer ?"Retainer" :"Credit"} available:</span> ${money(held)}</div>
 </div>
 <table><thead><tr><th>Date</th><th>Entry</th>${thermal ? "" : "<th>Reference</th><th>Method</th>"}<th class="right">Amount</th><th>Status</th></tr></thead><tbody>
 ${lines || `<tr><td colspan="${thermal ? 4 : 6}" class="muted">No entries yet.</td></tr>`}
 </tbody></table>`;

 const message = `Account ${account.code} from ${shopName}: balance due ${money(balanceDue)}${held > 0 ? `, ${customer ?"retainer" :"credit"} available ${money(held)}` :""}.`;
 const toolbarExtra = [
 `<a href="/api/print/statement?id=${escapeHtml(encodeURIComponent(id))}&paper=${thermal ? "a4" : "thermal"}">${thermal ? "A4 layout" : "80 mm receipt"}</a>`,
 `<a href="/api/export/data?view=statement&id=${escapeHtml(encodeURIComponent(id))}">CSV</a>`,
 `<a href="${escapeHtml(whatsappLink(account.mobile || account.phone, message))}" target="_blank" rel="noreferrer">WhatsApp</a>`,
 `<a href="${escapeHtml(mailtoLink(account.email, `Statement from ${shopName}`, message))}">Email</a>`,
 ].join("");

 return new NextResponse(printPage(`Statement - ${name}`, body, { paper: thermal ? "thermal" : "a4", toolbarExtra }), {
 headers: {"content-type":"text/html; charset=utf-8" },
 });
}
