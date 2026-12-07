import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { getAccount, getAccountBalances, getAccountStatement, getShop } from "@/lib/procedures";
import { accountDisplayName } from "@/lib/accounts";
import { dateStr, escapeHtml, money, printPage } from "@/lib/print";
import { paymentMethodLabel } from "@/lib/validation";

export async function GET(request: Request) {
  const session = await requireSession();
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return new NextResponse("Missing id", { status: 400 });
  const [shop, account, balances, rows] = await Promise.all([
    getShop(session.shopId),
    getAccount(session.shopId, id),
    getAccountBalances(session.shopId, id),
    getAccountStatement(session.shopId, id),
  ]);
  if (!account) return new NextResponse("Not found", { status: 404 });
  const name = accountDisplayName({ salutation: account.salutation, firstName: account.first_name, middleName: account.middle_name, lastName: account.last_name, parent: account.parent });
  const body = `
    <h1>${escapeHtml(shop?.name ?? "HissaabBook")}</h1>
    <h2>Account statement</h2>
    <div class="meta">
      <div><span>Account:</span> <strong>${escapeHtml(name)}</strong> (${escapeHtml(account.code)})</div>
      <div><span>Type:</span> ${account.is_customer ? "Customer" : "Distributor"}</div>
      <div><span>Balance:</span> <strong>${money(balances?.balance ?? 0)}</strong></div>
      <div><span>Opening:</span> ${money(balances?.opening_balance ?? 0)}</div>
      ${account.is_customer ? `<div><span>Retainer available:</span> ${money(balances?.retainer_available ?? 0)}</div>` : `<div><span>Credit available:</span> ${money(balances?.credit_available ?? 0)}</div>`}
    </div>
    <table><thead><tr><th>Date</th><th>Type</th><th>Reference</th><th>Method</th><th class="right">Amount</th><th class="right">Doc balance</th><th>Status</th></tr></thead><tbody>
      ${rows.map((r) => `<tr>
        <td>${dateStr(r.entry_date)}</td>
        <td>${escapeHtml(r.entry_kind)}</td>
        <td>${escapeHtml(r.reference)}</td>
        <td>${r.pay_method ? escapeHtml(paymentMethodLabel[r.pay_method] ?? String(r.pay_method)) : "—"}</td>
        <td class="right">${money(r.amount)}</td>
        <td class="right">${r.doc_balance === null || r.doc_balance === undefined ? "—" : money(r.doc_balance)}</td>
        <td>${r.paid === null ? "—" : r.paid ? "Paid" : "Open"}</td>
      </tr>`).join("") || `<tr><td colspan="7" class="muted">No entries.</td></tr>`}
    </tbody></table>`;
  return new NextResponse(printPage(`Statement - ${name}`, body), { headers: { "content-type": "text/html; charset=utf-8" } });
}

