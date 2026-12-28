import { NextResponse } from"next/server";
import { requireAccess } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import { getCustomerCreditNote, getCustomerCreditNoteDetails, getLabelMap, getShop, getAccount, getSettings, hasShopLogo } from"@/lib/procedures";
import { accountDisplayName } from"@/lib/accounts";
import { dateStr, escapeHtml, money, partyRows, printPage, shopHeader } from"@/lib/print";
import { whatsappLink } from"@/lib/share";

export async function GET(request: Request) {
 const session = await requireAccess(MODULE.CREDIT_NOTES, ACCESS.READ);
 const url = new URL(request.url);
 const id = url.searchParams.get("id");
 if (!id) return new NextResponse("Missing id", { status: 400 });
 const thermal = url.searchParams.get("paper") === "thermal";
 const [shop, settings, logo, note, cl] = await Promise.all([getShop(session.shopId), getSettings(session.shopId), hasShopLogo(session.shopId), getCustomerCreditNote(session.shopId, id), getLabelMap(session.shopId)]);
 if (!note) return new NextResponse("Not found", { status: 404 });
 const [details, account] = await Promise.all([getCustomerCreditNoteDetails(session.shopId, id), getAccount(session.shopId, note.account_id)]);
 const name = account ? accountDisplayName({ salutation: account.salutation, firstName: account.first_name, middleName: account.middle_name, lastName: account.last_name, parent: account.parent }) : note.account_id;

 const head = thermal
  ? `<tr><th>${escapeHtml(cl.ITEM)}</th><th class="right">Qty</th><th class="right">Rate</th><th class="right">Amount</th></tr>`
  : `<tr><th>${escapeHtml(cl.ITEM)}</th><th>${escapeHtml(cl.CODE)}</th><th class="right">Qty</th><th class="right">Rate</th><th class="right">Disc%</th><th class="right">GST%</th><th class="right">CGST</th><th class="right">SGST</th><th class="right">IGST</th><th class="right">Amount</th></tr>`;

 const lines = thermal
  ? details.map((l) => `<tr><td>${escapeHtml(l.item_name ?? "")}${l.batch ? ` <span class="muted">${escapeHtml(l.batch)}</span>` : ""}</td><td class="right">${Number(l.qty ?? 0)}</td><td class="right">${money(l.mrp)}</td><td class="right">${money(l.amount)}</td></tr>`).join("")
  : details.map((l) => `<tr><td>${escapeHtml(l.item_name ??"")}</td><td>${escapeHtml(l.batch ??"—")}</td><td class="right">${Number(l.qty ?? 0)}</td><td class="right">${money(l.mrp)}</td><td class="right">${Number(l.discount ?? 0)}</td><td class="right">${Number(l.vat ?? 0)}</td><td class="right">${money(l.cgstAmount)}</td><td class="right">${money(l.sgstAmount)}</td><td class="right">${money(l.igstAmount)}</td><td class="right">${money(l.amount)}</td></tr>`).join("");

 const body = `
 ${shopHeader({
 name: shop?.name ??"MedStock",
 address: settings?.address,
 city: settings?.city,
 phone: settings?.phone,
 gstin: settings?.gst_tin_number,
 hasLogo: Boolean(logo),
 })}
 <h2>Customer credit note CN-${escapeHtml(String(note.credit_note_number))}</h2>
 <div class="meta">
 <div><span>Date:</span> ${dateStr(note.note_date)}</div>
 <div><span>Customer:</span> <strong>${escapeHtml(name)}</strong></div>
 ${partyRows(account)}
 ${note.client ? `<div><span>Client:</span> ${escapeHtml(note.client)}</div>` :""}
 ${note.memo ? `<div><span>Memo:</span> ${escapeHtml(note.memo)}</div>` :""}
 </div>
 <table><thead>${head}</thead><tbody>${lines}</tbody></table>
 <div class="totals">
 <div><span>Subtotal</span><span>${money(note.total_amount)}</span></div>
 ${Number(note.totalCgst ?? 0) > 0 ? `<div><span>CGST</span><span>${money(note.totalCgst)}</span></div>` :""}
 ${Number(note.totalSgst ?? 0) > 0 ? `<div><span>SGST</span><span>${money(note.totalSgst)}</span></div>` :""}
 ${Number(note.totalIgst ?? 0) > 0 ? `<div><span>IGST</span><span>${money(note.totalIgst)}</span></div>` :""}
 <div><span>GST</span><span>${money(note.vat_amount)}</span></div>
 <div><span>Discount</span><span>- ${money(note.discount_amount)}</span></div>
 <div class="grand"><span>Total</span><span>${money(note.note_amount)}</span></div>
 <div><span>Balance</span><span>${money(note.balance)}</span></div>
 </div>`;

 const shopName = shop?.name ?? "MedStock";
 const message = `Credit note CN-${note.credit_note_number} from ${shopName} dated ${dateStr(note.note_date)}: total ${money(note.note_amount)}, balance ${money(note.balance)}.`;
 const toolbarExtra = [
  `<a href="/api/print/credit-note?id=${escapeHtml(encodeURIComponent(id!))}&paper=${thermal ? "a4" : "thermal"}">${thermal ? "A4 layout" : "80 mm receipt"}</a>`,
  `<a href="${escapeHtml(whatsappLink(account?.mobile || account?.phone, message))}" target="_blank" rel="noreferrer">WhatsApp</a>`,
 ].join("");
 return new NextResponse(printPage(`Credit note ${note.credit_note_number}`, body, { paper: thermal ? "thermal" : "a4", toolbarExtra }), { headers: {"content-type":"text/html; charset=utf-8" } });
}
