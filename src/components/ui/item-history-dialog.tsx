"use client";

import { useRef, useState, useTransition } from"react";
import { History, X } from"lucide-react";

import { cn } from"@/lib/utils";

type HistoryRow = {
 move_date: string;
 move_type: string;
 reference: string;
 party: string;
 qty: number;
 units: number | null;
 batch: string | null;
 amount: number;
};

export function ItemHistoryDialog({
 itemName,
 load,
}: {
 itemName: string;
 load: (itemName: string) => Promise<HistoryRow[]>;
}) {
 const dialogRef = useRef<HTMLDialogElement>(null);
 const [rows, setRows] = useState<HistoryRow[]>([]);
 const [pending, startTransition] = useTransition();

 function open() {
 dialogRef.current?.showModal();
 startTransition(async () => {
 const data = await load(itemName);
 setRows(data);
 });
 }

 const money = (v: number) =>
 `Rs ${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

 return (
 <>
 <button
 type="button"
 onClick={open}
 className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--row-hover)] hover:text-[var(--text)]"
 aria-label={`History for ${itemName}`}
 title="Item history"
 >
 <History size={15} />
 </button>
 <dialog
 ref={dialogRef}
 onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
 className="m-auto w-[min(95vw,700px)] rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-0 shadow-lift backdrop:bg-[var(--background)]/50 backdrop:backdrop-blur-sm"
 >
 <div className="p-6">
 <div className="flex items-center justify-between">
 <h3 className="text-base font-semibold tracking-tight text-[var(--text)]">
 History · {itemName}
 </h3>
 <button type="button" onClick={() => dialogRef.current?.close()} className="text-[var(--text-muted)] hover:text-[var(--text)]">
 <X size={18} />
 </button>
 </div>
 <div className="mt-4 max-h-96 overflow-auto">
 {pending ? (
 <p className="py-8 text-center text-sm text-[var(--text-muted)]">Loading…</p>
 ) : rows.length === 0 ? (
 <p className="py-8 text-center text-sm text-[var(--text-muted)]">No history for this item.</p>
 ) : (
 <table className="w-full text-sm">
 <thead>
 <tr className="border-b border-[var(--border)] text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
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
 {rows.map((row, i) => (
 <tr key={`${row.reference}-${i}`}>
 <td className={cn("whitespace-nowrap py-2 pr-3 text-[var(--text)]")}>
 {new Date(row.move_date).toLocaleString(undefined, { day:"2-digit", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit", hour12: true })}
 </td>
 <td className="py-2 pr-3">
 <span className={cn(
"inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold",
 row.move_type === "Purchase" ? "bg-[#FDF3E1] text-[#8B5500]"
 : row.move_type.startsWith("Credit Note (D") ? "bg-rose-50 text-rose-700"
 : row.move_type.startsWith("Credit Note (C") ? "bg-emerald-50 text-emerald-700"
 : row.move_type === "Reconciliation" ? "bg-slate-100 text-slate-600"
 : "bg-[#E4F0FB] text-[#1B5C94]"
 )}>
 {row.move_type}
 </span>
 </td>
 <td className="py-2 pr-3 text-[var(--text)]">{row.reference}</td>
 <td className="py-2 pr-3 text-[var(--text)]">{row.party}</td>
 <td className="py-2 pr-3 text-right tabular-nums text-[var(--text)]">
 {row.qty}{row.units ? ` (${row.units})` : ""}
 </td>
 <td className="py-2 pr-3 text-[var(--text-muted)]">{row.batch ?? "—"}</td>
 <td className="py-2 text-right tabular-nums font-medium text-[var(--text)]">{row.amount}</td>
 </tr>
 ))}
 </tbody>
 </table>
 )}
 </div>
 </div>
 </dialog>
 </>
 );
}
