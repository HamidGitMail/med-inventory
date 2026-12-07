import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { getBill, getBillDetails, getShop, getAccount } from "@/lib/procedures";
import { accountDisplayName } from "@/lib/accounts";
import { dateStr, escapeHtml, money, printPage } from "@/lib/print";

export async function GET(request: Request) {
  const session = await requireSession();
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return new NextResponse("Missing id", { status: 400 });
  const [shop, bill] = await Promise.all([getShop(session.shopId), getBill(session.shopId, id)]);
  if (!bill) return new NextResponse("Not found", { status: 404 });
  const [details, account] = await Promise.all([getBillDetails(session.shopId, id), getAccount(session.shopId, bill.account_id)]);
  const name = account ? accountDisplayName({ salutation: account.salutation, firstName: account.first_name, middleName: account.middle_name, lastName: account.last_name, parent: account.parent }) : bill.account_id;
  const body = `
    <h1>${escapeHtml(shop?.name ?? "HissaabBook")}</h1>
    <h2>Bill ${escapeHtml(bill.bill_number)}</h2>
    <div class="meta">
      <div><span>Date:</span> ${dateStr(bill.bill_date)}</div>
      <div><span>Distributor:</span> <strong>${escapeHtml(name)}</strong></div>
      <div><span>Type:</span> ${bill.bill_type}</div>
      ${bill.memo ? `<div><span>Memo:</span> ${escapeHtml(bill.memo)}</div>` : ""}
    </div>
    <table><thead><tr><th>Item</th><th>Batch</th><th class="right">Qty</th><th class="right">Rate</th><th class="right">Disc%</th><th class="right">VAT%</th><th class="right">Amount</th></tr></thead><tbody>
      ${details.map((l) => `<tr><td>${escapeHtml(l.item_name ?? "")}${l.pack ? ` <span class="muted">(${escapeHtml(l.pack)})</span>` : ""}</td><td>${escapeHtml(l.batch ?? "—")}</td><td class="right">${Number(l.qty ?? 0)}</td><td class="right">${money(l.rate ?? l.mrp)}</td><td class="right">${Number(l.discount ?? 0)}</td><td class="right">${Number(l.vat ?? 0)}</td><td class="right">${money(l.amount)}</td></tr>`).join("")}
    </tbody></table>
    <div class="totals">
      <div><span>Subtotal</span><span>${money(bill.total_amount)}</span></div>
      <div><span>VAT</span><span>${money(bill.vat_amount)}</span></div>
      <div><span>Discount</span><span>- ${money(bill.discount_amount)}</span></div>
      <div class="grand"><span>Total</span><span>${money(bill.bill_amount)}</span></div>
      <div><span>Paid</span><span>${money((Number(bill.bill_amount) - Number(bill.balance)))}</span></div>
      <div><span>Balance</span><span>${money(bill.balance)}</span></div>
    </div>`;
  return new NextResponse(printPage(`Bill ${bill.bill_number}`, body), { headers: { "content-type": "text/html; charset=utf-8" } });
}
