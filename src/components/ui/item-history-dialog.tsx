"use client";

import { useRef, useState, useTransition } from "react";
import { History, X } from "lucide-react";

import { cn } from "@/lib/utils";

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
        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-700 dark:hover:text-white"
        aria-label={`History for ${itemName}`}
        title="Item history"
      >
        <History size={15} />
      </button>
      <dialog
        ref={dialogRef}
        onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
        className="m-auto w-[min(95vw,700px)] rounded-3xl border border-white/60 bg-white/95 p-0 shadow-lift backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm dark:border-slate-700 dark:bg-slate-800/95"
      >
        <div className="p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold tracking-tight text-slate-900 dark:text-white">
              History · {itemName}
            </h3>
            <button type="button" onClick={() => dialogRef.current?.close()} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
              <X size={18} />
            </button>
          </div>
          <div className="mt-4 max-h-96 overflow-auto">
            {pending ? (
              <p className="py-8 text-center text-sm text-slate-500">Loading…</p>
            ) : rows.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">No purchase or sale history for this item.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-700">
                    <th className="py-2 pr-3 font-semibold">Date</th>
                    <th className="py-2 pr-3 font-semibold">Type</th>
                    <th className="py-2 pr-3 font-semibold">Ref</th>
                    <th className="py-2 pr-3 font-semibold">Party</th>
                    <th className="py-2 pr-3 text-right font-semibold">Qty</th>
                    <th className="py-2 pr-3 font-semibold">Batch</th>
                    <th className="py-2 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {rows.map((row, i) => (
                    <tr key={`${row.reference}-${i}`}>
                      <td className={cn("whitespace-nowrap py-2 pr-3 text-slate-600 dark:text-slate-300")}>
                        {new Date(row.move_date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                      </td>
                      <td className="py-2 pr-3">
                        <span className={cn(
                          "inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold",
                          row.move_type === "Purchase"
                            ? "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                            : "bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400"
                        )}>
                          {row.move_type}
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-slate-700 dark:text-slate-300">{row.reference}</td>
                      <td className="py-2 pr-3 text-slate-700 dark:text-slate-300">{row.party}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {row.qty}{row.units ? ` (${row.units})` : ""}
                      </td>
                      <td className="py-2 pr-3 text-slate-500 dark:text-slate-400">{row.batch ?? "—"}</td>
                      <td className="py-2 text-right tabular-nums font-medium text-slate-800 dark:text-slate-200">{money(row.amount)}</td>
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
