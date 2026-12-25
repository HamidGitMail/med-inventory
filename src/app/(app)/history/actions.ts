"use server";

import { requireSession } from "@/lib/auth";
import {
  getItemHistory,
  getCustomerHistory,
  getDistributorHistory,
  listAccounts,
  listItems,
  type AccountHistoryRow,
} from "@/lib/procedures";

export async function loadItemHistory(itemName: string, batch?: string) {
  const session = await requireSession();
  const rows = await getItemHistory(session.shopId, itemName, batch || undefined);
  return rows.map((r) => ({
    move_date: r.move_date.toISOString(),
    move_type: r.move_type,
    reference: r.reference,
    party: r.party,
    qty: Number(r.qty),
    units: r.units,
    batch: r.batch,
    amount: Number(r.amount),
  }));
}

export async function loadItems() {
  const session = await requireSession();
  const rows = await listItems(session.shopId, "");
  return rows.map((i) => ({ name: i.name, pack: i.pack }));
}

function mapHistory(rows: AccountHistoryRow[]) {
  return rows.map((r) => ({
    entry_date: r.entry_date.toISOString(),
    entry_type: r.entry_type,
    reference: r.reference,
    debit: Number(r.debit),
    credit: Number(r.credit),
    balance: Number(r.balance),
    memo: r.memo,
  }));
}

export async function loadCustomerHistory(accountId: string) {
  const session = await requireSession();
  return mapHistory(await getCustomerHistory(session.shopId, accountId));
}

export async function loadDistributorHistory(accountId: string) {
  const session = await requireSession();
  return mapHistory(await getDistributorHistory(session.shopId, accountId));
}

export async function loadAccounts(isCustomer: boolean) {
  const session = await requireSession();
  const rows = await listAccounts(session.shopId, isCustomer ? "customer" : "distributor", "");
  return rows.map((a) => ({ id: a.id, name: [a.first_name, a.last_name].filter(Boolean).join(" ") || a.code, code: a.code }));
}
