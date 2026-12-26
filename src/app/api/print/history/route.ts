import { NextResponse } from "next/server";

import { accountDisplayName } from "@/lib/accounts";
import { requireAccess } from "@/lib/auth";
import { ACCESS, MODULE } from "@/lib/modules";
import { dateStr, escapeHtml, money, printPage, shopHeader } from "@/lib/print";
import {
  getAccount,
  getCustomerHistory,
  getDistributorHistory,
  getItemHistory,
  getSettings,
  getShop,
  hasShopLogo,
} from "@/lib/procedures";

/** Printable copy of the History screen: one item's movements or one account's ledger. */
export async function GET(request: Request) {
  const session = await requireAccess(MODULE.REPORTS, ACCESS.READ);
  const params = new URL(request.url).searchParams;
  const type = params.get("type");

  let title: string;
  let heading: string;
  let subject: string;
  let table: string;

  if (type === "item") {
    const name = params.get("name");
    if (!name) return new NextResponse("Missing name", { status: 400 });
    const rows = await getItemHistory(session.shopId, name);
    const lines = rows
      .map((row) => {
        const qty = Number(row.qty);
        const qtyText = `${qty > 0 ? "+" : ""}${qty}${row.units ? ` (${row.units})` : ""}`;
        return `<tr><td>${dateStr(row.move_date)}</td><td>${escapeHtml(row.move_type)}</td><td>${escapeHtml(row.reference)}</td><td>${escapeHtml(row.party)}</td><td class="right">${escapeHtml(qtyText)}</td><td>${escapeHtml(row.batch ?? "—")}</td><td class="right">${money(row.amount)}</td></tr>`;
      })
      .join("");
    title = `Item history - ${name}`;
    heading = "Item history";
    subject = `<div><span>Item:</span> <strong>${escapeHtml(name)}</strong></div>`;
    table = `<table><thead><tr><th>Date</th><th>Type</th><th>Ref</th><th>Party</th><th class="right">Qty</th><th>Batch</th><th class="right">Amount</th></tr></thead><tbody>
      ${lines || '<tr><td colspan="7" class="muted">No history found.</td></tr>'}
      </tbody></table>`;
  } else if (type === "customer" || type === "distributor") {
    const id = params.get("id");
    if (!id) return new NextResponse("Missing id", { status: 400 });
    const customer = type === "customer";
    const account = await getAccount(session.shopId, id);
    if (!account || Boolean(account.is_customer) !== customer) return new NextResponse("Not found", { status: 404 });
    const rows = customer
      ? await getCustomerHistory(session.shopId, id)
      : await getDistributorHistory(session.shopId, id);
    const name = accountDisplayName({
      salutation: account.salutation,
      firstName: account.first_name,
      middleName: account.middle_name,
      lastName: account.last_name,
      parent: account.parent,
    });
    const lines = rows
      .map((row) => {
        const debit = Number(row.debit);
        const credit = Number(row.credit);
        return `<tr><td>${dateStr(row.entry_date)}</td><td>${escapeHtml(row.entry_type)}</td><td>${escapeHtml(row.reference)}</td><td class="right">${debit > 0 ? money(debit) : "—"}</td><td class="right">${credit > 0 ? money(credit) : "—"}</td><td class="right">${money(row.balance)}</td><td>${escapeHtml(row.memo ?? "")}</td></tr>`;
      })
      .join("");
    const label = customer ? "Customer" : "Distributor";
    title = `${label} ledger - ${name}`;
    heading = `${label} ledger`;
    subject = `<div><span>${label}:</span> <strong>${escapeHtml(name)}</strong> (${escapeHtml(account.code)})</div>`;
    table = `<table><thead><tr><th>Date</th><th>Type</th><th>Ref</th><th class="right">Debit</th><th class="right">Credit</th><th class="right">Balance</th><th>Memo</th></tr></thead><tbody>
      ${lines || '<tr><td colspan="7" class="muted">No transactions found.</td></tr>'}
      </tbody></table>`;
  } else {
    return new NextResponse("Unknown type", { status: 400 });
  }

  const [shop, settings, logo] = await Promise.all([
    getShop(session.shopId),
    getSettings(session.shopId),
    hasShopLogo(session.shopId),
  ]);

  const body = `
    ${shopHeader({
      name: shop?.name ?? "HissaabBook",
      address: settings?.address,
      city: settings?.city,
      phone: settings?.phone,
      gstin: settings?.gst_tin_number,
      hasLogo: Boolean(logo),
    })}
    <h2>${heading}</h2>
    <div class="meta">${subject}<div><span>Printed:</span> ${dateStr(new Date())}</div></div>
    ${table}`;

  return new NextResponse(printPage(title, body), {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}
