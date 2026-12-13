"use client";

import Link from "next/link";
import { Pencil, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { BulkBar, useBulkSelect } from "@/components/ui/bulk-bar";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { useCurrency } from "@/components/currency-context";
import { type DocumentLine, LineItemsDialog } from "@/components/ui/line-items-dialog";
import { PaginationControls, usePagination } from "@/components/ui/paginated-table";
import { SortHeader, useSortable, type SortState } from "@/components/ui/sortable-table";
import { formatDate, formatMoney } from "@/lib/utils";
import { invoiceTypeLabel } from "@/lib/validation";

export type InvoiceTableRow = {
  id: string;
  invoice_number: number;
  invoice_type: number;
  invoice_date: string;
  account_id: string;
  account_code: string;
  account_name: string;
  invoice_amount: number;
  balance: number;
  paid: boolean;
  memo: string | null;
  client: string | null;
};

const typeTone: Record<number, "sky" | "violet" | "amber" | "rose"> = {
  1: "sky", 2: "violet", 3: "amber", 4: "rose",
};

export function InvoiceTable({
  rows,
  deleteAction,
  lineItemsAction,
}: {
  rows: InvoiceTableRow[];
  deleteAction: (id: string) => Promise<void>;
  lineItemsAction: (id: string) => Promise<DocumentLine[]>;
}) {
  const currency = useCurrency();
  const money = (v: unknown) => formatMoney(v, currency);
  const { sorted, sort, toggle } = useSortable(rows, { key: "invoice_number", dir: "desc" } as SortState);
  const { sliced, page, setPage, total, pageSize } = usePagination(sorted);
  const ids = rows.map((r) => r.id);
  const { selected, toggle: toggleRow, toggleAll, clear, allSelected } = useBulkSelect(ids);

  const hc = "px-3 py-3";

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400">
              <th className="px-5 py-3">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  className="size-3.5 rounded border-slate-300 text-emerald-600"
                  aria-label="Select all"
                />
              </th>
              <SortHeader label="#" sortKey="invoice_number" sort={sort} onSort={toggle} className={hc} />
              <SortHeader label="Date" sortKey="invoice_date" sort={sort} onSort={toggle} className={hc} />
              <SortHeader label="Account" sortKey="account_name" sort={sort} onSort={toggle} className={hc} />
              <th className={`${hc} font-semibold`}>Type</th>
              <SortHeader label="Amount" sortKey="invoice_amount" sort={sort} onSort={toggle} className={`${hc} text-right`} />
              <SortHeader label="Balance" sortKey="balance" sort={sort} onSort={toggle} className={`${hc} text-right`} />
              <th className={`${hc} font-semibold`}>Status</th>
              <th className="px-5 py-3 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
            {sliced.map((inv) => (
              <tr key={inv.id} className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/50 ${selected.has(inv.id) ? "bg-emerald-50/50 dark:bg-emerald-900/10" : ""}`}>
                <td className="px-5 py-3">
                  <input
                    type="checkbox"
                    checked={selected.has(inv.id)}
                    onChange={() => toggleRow(inv.id)}
                    className="size-3.5 rounded border-slate-300 text-emerald-600"
                    aria-label={`Select invoice ${inv.invoice_number}`}
                  />
                </td>
                <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                  #{inv.invoice_number}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-slate-600 dark:text-slate-300">
                  {formatDate(inv.invoice_date)}
                </td>
                <td className="px-3 py-3">
                  <Link href={`/invoices?edit=${inv.id}`} className="font-medium text-slate-900 hover:text-emerald-700 dark:text-white dark:hover:text-emerald-400">
                    {inv.account_name}
                  </Link>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {inv.account_code}{inv.client ? ` · ${inv.client}` : ""}
                  </p>
                </td>
                <td className="px-3 py-3">
                  <Badge tone={typeTone[inv.invoice_type] ?? "slate"}>
                    {invoiceTypeLabel[inv.invoice_type] ?? "Invoice"}
                  </Badge>
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right font-medium text-slate-800 dark:text-slate-200">
                  {money(inv.invoice_amount)}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right text-slate-600 dark:text-slate-300">
                  {money(inv.balance)}
                </td>
                <td className="px-3 py-3">
                  <Badge tone={inv.paid ? "emerald" : "amber"}>
                    {inv.paid ? "Paid" : "Unpaid"}
                  </Badge>
                </td>
                <td className="px-5 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <LineItemsDialog
                      label="Items"
                      title={`Invoice #${inv.invoice_number}`}
                      subtitle={inv.account_name}
                      load={lineItemsAction.bind(null, inv.id)}
                    />
                    <a href={`/api/print/invoice?id=${inv.id}`} target="_blank" className="rounded-md px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-700 dark:hover:text-white" title="Print">Print</a>
                    {!inv.paid && (
                      <Link
                        href={`/payments?kind=customer&account=${inv.account_id}&doc=${inv.id}`}
                        className="rounded-md px-2 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-900/30"
                        title={`Receive payment for invoice #${inv.invoice_number}`}
                      >
                        Pay
                      </Link>
                    )}
                    <Link
                      href={`/invoices?edit=${inv.id}`}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-700 dark:hover:text-white"
                      aria-label={`Edit invoice ${inv.invoice_number}`}
                    >
                      <Pencil size={15} />
                    </Link>
                    <form action={deleteAction.bind(null, inv.id)}>
                      <ConfirmSubmit
                        message={`Delete invoice #${inv.invoice_number}? Its line items and receipts will be removed.`}
                        className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-900/20"
                      >
                        <Trash2 size={15} />
                      </ConfirmSubmit>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <PaginationControls page={page} pageSize={pageSize} total={total} setPage={setPage} />
      <BulkBar count={selected.size} onClear={clear}>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Bulk actions coming soon
        </span>
      </BulkBar>
    </>
  );
}
