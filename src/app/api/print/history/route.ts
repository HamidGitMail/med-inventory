import { NextResponse } from "next/server";

import { accountDisplayName } from "@/lib/accounts";
import { requireAccess } from "@/lib/auth";
import { ACCESS, MODULE } from "@/lib/modules";
import { escapeHtml, money, printPage, shopHeader } from "@/lib/print";
import {
  getAccount,
  getCustomerHistory,
  getDistributorHistory,
  getItemHistory,
  getSettings,
  getShop,
  hasShopLogo,
} from "@/lib/procedures";

// Same date and time format as the History screen. The server renders a fallback;
// the script below rewrites it in the browser's time zone so paper matches screen.
const DATE_FORMAT = { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true } as const;
const localTimes = `<script>document.querySelectorAll('time').forEach((t)=>{t.textContent=new Date(t.dateTime).toLocaleString('en-GB',${JSON.stringify(DATE_FORMAT)});});</script>`;

const timeCell = (value: Date) =>
  `<td><time datetime="${value.toISOString()}">${escapeHtml(value.toLocaleString("en-GB", DATE_FORMAT))}</time></td>`;

const emptyRow = (columns: number, text: string) => `<tr><td colspan="${columns}" class="muted">${text}</td></tr>`;

export async function GET(request: Request) {
  // History sits under the Reports module in the navigation.
  const session = await requireAccess(MODULE.REPORTS, ACCESS.READ);
  const params = new URL(request.url).searchParams;
  const kind = params.get("kind");

  let title: string;
  let meta: string;
  let table: string;

  if (kind === "item") {
    const item = params.get("item");
    if (!item) return new NextResponse("Missing item", { status: 400 });

    const rows = await getItemHistory(session.shopId, item);
    const lines = rows
      .map((row) => {
        const qty = Number(row.qty);
        return `<tr>${timeCell(row.move_date)}<td>${escapeHtml(row.move_type)}</td><td>${escapeHtml(row.reference)}</td><td>${escapeHtml(row.party)}</td><td class="right">${qty > 0 ? "+" : ""}${qty}${row.units ? ` (${row.units})` : ""}</td><td>${escapeHtml(row.batch ?? "—")}</td><td class="right">${money(row.amount)}</td></tr>`;
      })
      .join("");

    title = "Item history";
    meta = `<div><span>Item:</span> <strong>${escapeHtml(item)}</strong></div>`;
    table = `<table><thead><tr><th>Date</th><th>Type</th><th>Ref</th><th>Party</th><th class="right">Qty</th><th>Batch</th><th class="right">Amount</th></tr></thead><tbody>
 ${lines || emptyRow(7, "No history found.")}
 </tbody></table>`;
  } else if (kind === "customer" || kind === "distributor") {
    const id = params.get("id");
    if (!id) return new NextResponse("Missing id", { status: 400 });

    const account = await getAccount(session.shopId, id);
    if (!account) return new NextResponse("Not found", { status: 404 });

    const customer = kind === "customer";
    const rows = await (customer ? getCustomerHistory : getDistributorHistory)(session.shopId, id);
    const lines = rows
      .map((row) => {
        const debit = Number(row.debit);
        const credit = Number(row.credit);
        return `<tr>${timeCell(row.entry_date)}<td>${escapeHtml(row.entry_type)}</td><td>${escapeHtml(row.reference)}</td><td class="right">${debit > 0 ? money(debit) : "—"}</td><td class="right">${credit > 0 ? money(credit) : "—"}</td><td class="right">${money(row.balance)}</td><td>${escapeHtml(row.memo ?? "")}</td></tr>`;
      })
      .join("");
    const name = accountDisplayName({
      salutation: account.salutation,
      firstName: account.first_name,
      middleName: account.middle_name,
      lastName: account.last_name,
      parent: account.parent,
    });

    title = customer ? "Customer ledger" : "Distributor ledger";
    meta = `<div><span>Account:</span> <strong>${escapeHtml(name)}</strong> (${escapeHtml(account.code)})</div>`;
    table = `<table><thead><tr><th>Date</th><th>Type</th><th>Ref</th><th class="right">Debit</th><th class="right">Credit</th><th class="right">Balance</th><th>Memo</th></tr></thead><tbody>
 ${lines || emptyRow(7, "No transactions found.")}
 </tbody></table>`;
  } else {
    return new NextResponse("Unknown kind", { status: 400 });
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
 <h2>${title}</h2>
 <div class="meta">${meta}</div>
 ${table}
 ${localTimes}`;

  return new NextResponse(printPage(title, body), {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}
