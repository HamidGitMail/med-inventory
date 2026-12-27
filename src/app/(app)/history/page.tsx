"use client";

import { useEffect, useState, useTransition } from "react";
import { History, Printer } from "lucide-react";

import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { cn } from "@/lib/utils";

import { loadItemHistory, loadCustomerHistory, loadDistributorHistory, loadAccounts, loadItems } from "./actions";

type Tab = "item" | "customer" | "distributor";

type ItemRow = { move_date: string; move_type: string; reference: string; party: string; qty: number; units: number | null; batch: string | null; amount: number };
type AcctRow = { entry_date: string; entry_type: string; reference: string; debit: number; credit: number; balance: number; memo: string | null };
type Account = { id: string; name: string; code: string };
type Item = { name: string; pack: string | null };

const TYPE_COLORS: Record<string, string> = {
  Purchase: "bg-[#FDF3E1] text-[#8B5500]",
  Sale: "bg-[#E4F0FB] text-[#1B5C94]",
  "Credit Note (Distributor)": "bg-rose-50 text-rose-700",
  "Credit Note (Customer)": "bg-emerald-50 text-emerald-700",
  Reconciliation: "bg-slate-100 text-slate-600",
};

const ENTRY_COLORS: Record<string, string> = {
  "Opening Balance": "bg-slate-100 text-slate-600",
  Invoice: "bg-[#E4F0FB] text-[#1B5C94]",
  Bill: "bg-[#FDF3E1] text-[#8B5500]",
  Payment: "bg-emerald-50 text-emerald-700",
  "Credit Note": "bg-rose-50 text-rose-700",
};

function fmtDate(v: string) {
  return new Date(v).toLocaleString(undefined, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });
}
function fmtMoney(v: number) { return `Rs ${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }

function PrintLink({ params }: { params: Record<string, string> }) {
  return (
    <a
      href={`/api/print/history?${new URLSearchParams(params)}`}
      target="_blank"
      rel="noreferrer"
      className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-alt)]"
    >
      <Printer size={14} />
      Print
    </a>
  );
}

export default function HistoryPage() {
  const [tab, setTab] = useState<Tab>("item");
  const [pending, startTransition] = useTransition();

  // Item tab
  const [items, setItems] = useState<Item[]>([]);
  const [itemName, setItemName] = useState("");
  const [itemRows, setItemRows] = useState<ItemRow[]>([]);

  // Account tabs
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState("");
  const [acctRows, setAcctRows] = useState<AcctRow[]>([]);

  useEffect(() => {
    startTransition(async () => {
      setItems(await loadItems());
    });
  }, []);

  function switchTab(t: Tab) {
    setTab(t);
    setItemName("");
    setItemRows([]);
    setAcctRows([]);
    setAccountId("");
    if (t === "customer" || t === "distributor") {
      startTransition(async () => {
        setAccounts(await loadAccounts(t === "customer"));
      });
    }
  }

  function pickItem(name: string) {
    setItemName(name);
    if (!name) { setItemRows([]); return; }
    startTransition(async () => {
      setItemRows(await loadItemHistory(name));
    });
  }

  function pickAccount(id: string) {
    setAccountId(id);
    if (!id) { setAcctRows([]); return; }
    startTransition(async () => {
      setAcctRows(tab === "customer" ? await loadCustomerHistory(id) : await loadDistributorHistory(id));
    });
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: "item", label: "Item" },
    { key: "customer", label: "Customer" },
    { key: "distributor", label: "Distributor" },
  ];

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">History</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">Item movements, customer ledger and distributor ledger.</p>
        </div>
        <div className="flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => switchTab(t.key)} className={tab === t.key ? "rounded-md bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] shadow-card" : "rounded-md px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"}>{t.label}</button>
          ))}
        </div>
      </div>

      {tab === "item" && (
        <Card>
          <CardHeader className="flex flex-wrap items-center gap-3">
            <CardTitle className="flex items-center gap-2"><History size={16} /> Item History</CardTitle>
            <SearchableSelect
              id="history-item"
              className="w-64"
              placeholder="Search item..."
              value={itemName}
              options={items.map((item) => ({ value: item.name, label: item.name, detail: item.pack ?? undefined }))}
              onChange={(e) => pickItem(e.target.value)}
            />
            {itemName && <PrintLink params={{ type: "item", name: itemName }} />}
          </CardHeader>
          <CardBody>
            {pending ? <p className="py-6 text-center text-sm text-[var(--text-muted)]">Loading...</p>
            : itemRows.length === 0 ? <p className="py-6 text-center text-sm text-[var(--text-muted)]">{itemName ? "No history found." : "Select an item to view its history."}</p>
            : (
              <div className="max-h-[60vh] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10">
                    <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="py-2 pr-3 font-semibold">Date</th>
                      <th className="py-2 pr-3 font-semibold">Type</th>
                      <th className="py-2 pr-3 font-semibold">Ref</th>
                      <th className="py-2 pr-3 font-semibold">Party</th>
                      <th className="py-2 pr-3 text-right font-semibold">Qty</th>
                      <th className="py-2 pr-3 font-semibold">Batch</th>
                      <th className="py-2 text-right font-semibold">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {itemRows.map((row, i) => (
                      <tr key={`${row.reference}-${i}`}>
                        <td className="whitespace-nowrap py-2 pr-3 text-[var(--text)]">{fmtDate(row.move_date)}</td>
                        <td className="py-2 pr-3">
                          <span className={cn("inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold", TYPE_COLORS[row.move_type] ?? "bg-slate-100 text-slate-600")}>{row.move_type}</span>
                        </td>
                        <td className="py-2 pr-3 text-[var(--text)]">{row.reference}</td>
                        <td className="py-2 pr-3 text-[var(--text)]">{row.party}</td>
                        <td className={`py-2 pr-3 text-right tabular-nums font-medium ${row.qty < 0 ? "text-rose-600" : "text-[var(--color-teal)]"}`}>
                          {row.qty > 0 ? "+" : ""}{row.qty}{row.units ? ` (${row.units})` : ""}
                        </td>
                        <td className="py-2 pr-3 text-[var(--text-muted)]">{row.batch ?? "—"}</td>
                        <td className="py-2 text-right tabular-nums text-[var(--text)]">{fmtMoney(row.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {(tab === "customer" || tab === "distributor") && (
        <Card>
          <CardHeader className="flex flex-wrap items-center gap-3">
            <CardTitle className="flex items-center gap-2"><History size={16} /> {tab === "customer" ? "Customer" : "Distributor"} Ledger</CardTitle>
            <select value={accountId} onChange={(e) => pickAccount(e.currentTarget.value)} className="rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--text)]">
              <option value="">Select {tab === "customer" ? "customer" : "distributor"}...</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.code})</option>)}
            </select>
            {accountId && <PrintLink params={{ type: tab, id: accountId }} />}
          </CardHeader>
          <CardBody>
            {pending ? <p className="py-6 text-center text-sm text-[var(--text-muted)]">Loading...</p>
            : acctRows.length === 0 ? <p className="py-6 text-center text-sm text-[var(--text-muted)]">{accountId ? "No transactions found." : `Select a ${tab} to view their ledger.`}</p>
            : (
              <div className="max-h-[60vh] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10">
                    <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="py-2 pr-3 font-semibold">Date</th>
                      <th className="py-2 pr-3 font-semibold">Type</th>
                      <th className="py-2 pr-3 font-semibold">Ref</th>
                      <th className="py-2 pr-3 text-right font-semibold">Debit</th>
                      <th className="py-2 pr-3 text-right font-semibold">Credit</th>
                      <th className="py-2 pr-3 text-right font-semibold">Balance</th>
                      <th className="py-2 font-semibold">Memo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {acctRows.map((row, i) => (
                      <tr key={`${row.reference}-${i}`}>
                        <td className="whitespace-nowrap py-2 pr-3 text-[var(--text)]">{fmtDate(row.entry_date)}</td>
                        <td className="py-2 pr-3">
                          <span className={cn("inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold", ENTRY_COLORS[row.entry_type] ?? "bg-slate-100 text-slate-600")}>{row.entry_type}</span>
                        </td>
                        <td className="py-2 pr-3 text-[var(--text)]">{row.reference}</td>
                        <td className="py-2 pr-3 text-right tabular-nums text-[var(--text)]">{row.debit > 0 ? fmtMoney(row.debit) : "—"}</td>
                        <td className="py-2 pr-3 text-right tabular-nums text-[var(--text)]">{row.credit > 0 ? fmtMoney(row.credit) : "—"}</td>
                        <td className={`py-2 pr-3 text-right tabular-nums font-medium ${row.balance < 0 ? "text-rose-600" : "text-[var(--text)]"}`}>{fmtMoney(row.balance)}</td>
                        <td className="py-2 text-[var(--text-muted)] max-w-[200px] truncate">{row.memo ?? ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
