"use client";

import Link from"next/link";
import { Pencil, Trash2 } from"lucide-react";

import { Badge } from"@/components/ui/badge";
import { BulkBar, useBulkSelect } from"@/components/ui/bulk-bar";
import { ConfirmSubmit } from"@/components/ui/confirm-submit";
import { useCurrency } from"@/components/currency-context";
import { type DocumentLine, LineItemsDialog } from"@/components/ui/line-items-dialog";
import { PaginationControls, usePagination } from"@/components/ui/paginated-table";
import { SortHeader, useSortable, type SortState } from"@/components/ui/sortable-table";
import { formatDate, formatMoney } from"@/lib/utils";
import { invoiceTypeLabel } from"@/lib/validation";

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
 created_by?: string | null;
};

const typeTone: Record<number,"sky" |"violet" |"amber" |"rose"> = {
 1:"sky", 2:"violet", 3:"amber", 4:"rose",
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
 const { sorted, sort, toggle } = useSortable(rows, { key:"invoice_number", dir:"desc" } as SortState);
 const { sliced, page, setPage, total, pageSize } = usePagination(sorted);
 const ids = rows.map((r) => r.id);
 const { selected, toggle: toggleRow, toggleAll, clear, allSelected } = useBulkSelect(ids);

 const hc ="px-3 py-3";

 return (
 <>
 <div className="overflow-x-auto">
 <table className="w-full text-sm">
 <thead>
 <tr className="border-b border-[var(--border)] bg-[var(--card-head)] text-left text-[10.5px] font-semibold uppercase tracking-[.06em] text-[var(--table-head-text)]">
 <th className="px-5 py-3 hidden md:table-cell">
 <input
 type="checkbox"
 checked={allSelected}
 onChange={toggleAll}
 className="size-3.5 rounded border-[var(--border)] text-[var(--color-teal)]"
 aria-label="Select all"
 />
 </th>
 <SortHeader label="#" sortKey="invoice_number" sort={sort} onSort={toggle} className={hc} />
 <SortHeader label="Date" sortKey="invoice_date" sort={sort} onSort={toggle} className={hc} />
 <SortHeader label="Account" sortKey="account_name" sort={sort} onSort={toggle} className={hc} />
 <th className={`${hc} font-semibold hidden md:table-cell`}>Type</th>
 <SortHeader label="Amount" sortKey="invoice_amount" sort={sort} onSort={toggle} className={`${hc} text-right`} />
 <SortHeader label="Balance" sortKey="balance" sort={sort} onSort={toggle} className={`${hc} text-right hidden md:table-cell`} />
 <th className={`${hc} font-semibold hidden md:table-cell`}>Status</th>
 <th className={`${hc} font-semibold hidden lg:table-cell`}>By</th>
 <th className="px-5 py-3 text-right font-semibold">Actions</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-[var(--border)]/60">
 {sliced.map((inv) => (
 <tr key={inv.id} className={`transition-colors hover:bg-[var(--row-hover)] ${selected.has(inv.id) ?"bg-[var(--color-teal)]/5" :""}`}>
 <td className="px-5 py-3 hidden md:table-cell">
 <input
 type="checkbox"
 checked={selected.has(inv.id)}
 onChange={() => toggleRow(inv.id)}
 className="size-3.5 rounded border-[var(--border)] text-[var(--color-teal)]"
 aria-label={`Select invoice ${inv.invoice_number}`}
 />
 </td>
 <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-[var(--text-muted)]">
 #{inv.invoice_number}
 </td>
 <td className="whitespace-nowrap px-3 py-3 text-[12.5px] text-[var(--text)]">
 {formatDate(inv.invoice_date)}
 </td>
 <td className="px-3 py-3">
 <Link href={`/invoices?edit=${inv.id}`} className="font-semibold text-[var(--color-teal)] hover:text-[var(--color-teal-light)]">
 {inv.account_name}
 </Link>
 <p className="text-xs text-[var(--text-muted)]">
 {inv.account_code}{inv.client ? ` · ${inv.client}` :""}
 </p>
 </td>
 <td className="px-3 py-3 hidden md:table-cell">
 <Badge tone={typeTone[inv.invoice_type] ??"slate"}>
 {invoiceTypeLabel[inv.invoice_type] ??"Invoice"}
 </Badge>
 </td>
 <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-[12.5px] font-medium text-[var(--text)]">
 {money(inv.invoice_amount)}
 </td>
 <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-[12.5px] text-[var(--text-muted)] hidden md:table-cell">
 {money(inv.balance)}
 </td>
 <td className="px-3 py-3 hidden md:table-cell">
 <Badge tone={inv.paid ?"emerald" :"amber"}>
 {inv.paid ?"Paid" :"Unpaid"}
 </Badge>
 </td>
 <td className="px-3 py-3 text-xs text-[var(--text-muted)] hidden lg:table-cell">{inv.created_by ?? "—"}</td>
 <td className="px-5 py-3">
 <div className="flex items-center justify-end gap-1">
 <LineItemsDialog
 label="Items"
 title={`Invoice #${inv.invoice_number}`}
 subtitle={inv.account_name}
 load={lineItemsAction.bind(null, inv.id)}
 />
 <a href={`/api/print/invoice?id=${inv.id}`} target="_blank" className="rounded-md px-2 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--row-hover)] hover:text-[var(--text)]" title="Print">Print</a>
 {!inv.paid && (
 <Link
 href={`/payments?kind=customer&account=${inv.account_id}&doc=${inv.id}&new=1`}
 className="rounded-md px-2 py-1.5 text-xs font-semibold text-[var(--color-teal)] hover:bg-[var(--row-hover)]"
 title={`Receive payment for invoice #${inv.invoice_number}`}
 >
 Pay
 </Link>
 )}
 <Link
 href={`/invoices?edit=${inv.id}`}
 className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--row-hover)] hover:text-[var(--text)]"
 aria-label={`Edit invoice ${inv.invoice_number}`}
 >
 <Pencil size={15} />
 </Link>
 <form action={deleteAction.bind(null, inv.id)}>
 <ConfirmSubmit
 message={`Delete invoice #${inv.invoice_number}? Its line items and receipts will be removed.`}
 className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600"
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
 <span className="text-xs text-[var(--text-muted)]">
 Bulk actions coming soon
 </span>
 </BulkBar>
 </>
 );
}
