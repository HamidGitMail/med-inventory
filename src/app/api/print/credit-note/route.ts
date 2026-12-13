import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { getCustomerCreditNote, getCustomerCreditNoteDetails, getShop, getAccount, getSettings, hasShopLogo } from "@/lib/procedures";
import { accountDisplayName } from "@/lib/accounts";
import { dateStr, escapeHtml, money, partyRows, printPage, shopHeader } from "@/lib/print";

export async function GET(request: Request) {
  const session = await requireSession();
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return new NextResponse("Missing id", { status: 400 });
  const [shop, settings, logo, note] = await Promise.all([getShop(session.shopId), getSettings(session.shopId), hasShopLogo(session.shopId), getCustomerCreditNote(session.shopId, id)]);
  if (!note) return new NextResponse("Not found", { status: 404 });
  const [details, account] = await Promise.all([getCustomerCreditNoteDetails(session.shopId, id), getAccount(session.shopId, note.account_id)]);
  const name = account ? accountDisplayName({ salutation: account.salutation, firstName: account.first_name, middleName: account.middle_name, lastName: account.last_name, parent: account.parent }) : note.account_id;
  const body = `
    ${shopHeader({
      name: shop?.name ?? "HissaabBook",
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
      ${note.client ? `<div><span>Client:</span> ${escapeHtml(note.client)}</div>` : ""}
      ${note.memo ? `<div><span>Memo:</span> ${escapeHtml(note.memo)}</div>` : ""}
    </div>
    <table><thead><tr><th>Item</th><th>Batch</th><th class="right">Qty</th><th class="right">Rate</th><th class="right">Disc%</th><th class="right">GST%</th><th class="right">Amount</th></tr></thead><tbody>
      ${details.map((l) => `<tr><td>${escapeHtml(l.item_name ?? "")}</td><td>${escapeHtml(l.batch ?? "—")}</td><td class="right">${Number(l.qty ?? 0)}</td><td class="right">${money(l.mrp)}</td><td class="right">${Number(l.discount ?? 0)}</td><td class="right">${Number(l.vat ?? 0)}</td><td class="right">${money(l.amount)}</td></tr>`).join("")}
    </tbody></table>
    <div class="totals">
      <div><span>Subtotal</span><span>${money(note.total_amount)}</span></div>
      <div><span>GST</span><span>${money(note.vat_amount)}</span></div>
      <div><span>Discount</span><span>- ${money(note.discount_amount)}</span></div>
      <div class="grand"><span>Total</span><span>${money(note.note_amount)}</span></div>
      <div><span>Balance</span><span>${money(note.balance)}</span></div>
    </div>`;
  return new NextResponse(printPage(`Credit note ${note.credit_note_number}`, body), { headers: { "content-type": "text/html; charset=utf-8" } });
}
