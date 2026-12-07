import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { getInvoice, getInvoiceDetails, getShop, getAccount } from "@/lib/procedures";
import { accountDisplayName } from "@/lib/accounts";
import { dateStr, escapeHtml, money, printPage } from "@/lib/print";

export async function GET(request: Request) {
  const session = await requireSession();
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return new NextResponse("Missing id", { status: 400 });
  const [shop, invoice] = await Promise.all([getShop(session.shopId), getInvoice(session.shopId, id)]);
  if (!invoice) return new NextResponse("Not found", { status: 404 });
  const [details, account] = await Promise.all([getInvoiceDetails(session.shopId, id), getAccount(session.shopId, invoice.account_id)]);
  const name = account ? accountDisplayName({ salutation: account.salutation, firstName: account.first_name, middleName: account.middle_name, lastName: account.last_name, parent: account.parent }) : invoice.account_id;
  const body = `
    <h1>${escapeHtml(shop?.name ?? "HissaabBook")}</h1>
    <h2>Invoice ${escapeHtml(String(invoice.invoice_number))}</h2>
    <div class="meta">
      <div><span>Date:</span> ${dateStr(invoice.invoice_date)}</div>
      <div><span>Customer:</span> <strong>${escapeHtml(name)}</strong></div>
      <div><span>Type:</span> ${invoice.invoice_type}</div>
      ${invoice.client ? `<div><span>Client:</span> ${escapeHtml(invoice.client)}</div>` : ""}
      ${invoice.memo ? `<div><span>Memo:</span> ${escapeHtml(invoice.memo)}</div>` : ""}
    </div>
    <table><thead><tr><th>Item</th><th>Batch</th><th class="right">Qty</th><th class="right">Rate</th><th class="right">Disc%</th><th class="right">VAT%</th><th class="right">Amount</th></tr></thead><tbody>
      ${details.map((l) => `<tr><td>${escapeHtml(l.item_name ?? "")}${l.pack ? ` <span class="muted">(${escapeHtml(l.pack)})</span>` : ""}</td><td>${escapeHtml(l.batch ?? "—")}</td><td class="right">${Number(l.qty ?? 0)}</td><td class="right">${money(l.rate ?? l.mrp)}</td><td class="right">${Number(l.discount ?? 0)}</td><td class="right">${Number(l.vat ?? 0)}</td><td class="right">${money(l.amount)}</td></tr>`).join("")}
    </tbody></table>
    <div class="totals">
      <div><span>Subtotal</span><span>${money(invoice.total_amount)}</span></div>
      <div><span>VAT</span><span>${money(invoice.vat_amount)}</span></div>
      <div><span>Discount</span><span>- ${money(invoice.discount_amount)}</span></div>
      <div class="grand"><span>Total</span><span>${money(invoice.invoice_amount)}</span></div>
      <div><span>Paid</span><span>${money((Number(invoice.invoice_amount) - Number(invoice.balance)))}</span></div>
      <div><span>Balance</span><span>${money(invoice.balance)}</span></div>
    </div>`;
  return new NextResponse(printPage(`Invoice ${invoice.invoice_number}`, body), { headers: { "content-type": "text/html; charset=utf-8" } });
}
