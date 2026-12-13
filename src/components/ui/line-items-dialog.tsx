"use client";

import { useRef, useState } from "react";
import { X } from "lucide-react";

import { formatMoney } from "@/lib/utils";

export type DocumentLine = {
  id: string;
  itemName: string;
  pack: string;
  batch: string;
  qty: number;
  units: number | null;
  rate: number;
  discount: number;
  vat: number;
  amount: number;
  free: number;
  hsnCode: string;
  expDate: string;
};

type LoadState = {
  loading: boolean;
  error: string | null;
  rows: DocumentLine[];
};

/**
 * Compact popup that loads a bill's or invoice's line items on demand, so the
 * list pages stay a single query until someone actually opens the details.
 */
export function LineItemsDialog({
  label,
  title,
  subtitle,
  load,
}: {
  label: string;
  title: string;
  subtitle?: string;
  load: () => Promise<DocumentLine[]>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<LoadState>({
    loading: false,
    error: null,
    rows: [],
  });

  async function open() {
    dialogRef.current?.showModal();
    setState({ loading: true, error: null, rows: [] });
    try {
      const rows = await load();
      setState({ loading: false, error: null, rows });
    } catch {
      setState({
        loading: false,
        error: "The line items could not be loaded.",
        rows: [],
      });
    }
  }

  const total = state.rows.reduce((sum, row) => sum + row.amount, 0);

  return (
    <>
      <button
        type="button"
        onClick={open}
        className="rounded-md px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        title="Line items"
      >
        {label}
      </button>
      <dialog
        ref={dialogRef}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="m-auto w-[min(94vw,760px)] rounded-3xl border border-white/60 bg-white/95 p-0 text-left shadow-lift backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-base font-semibold tracking-tight text-slate-900">
              {title}
            </h3>
            {subtitle ? (
              <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {state.loading ? (
          <p className="px-6 py-10 text-center text-sm text-slate-500">
            Loading line items…
          </p>
        ) : state.error ? (
          <p className="px-6 py-10 text-center text-sm font-medium text-rose-700">
            {state.error}
          </p>
        ) : state.rows.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-slate-500">
            This document has no line items.
          </p>
        ) : (
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50/95 backdrop-blur">
                <tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-2.5 font-semibold">Item</th>
                  <th className="px-3 py-2.5 font-semibold">Pack</th>
                  <th className="px-3 py-2.5 font-semibold">Batch</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Qty</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Units</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Rate</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.rows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-800">
                        {row.itemName || "—"}
                      </div>
                      <div className="text-xs text-slate-500">
                        {row.hsnCode ? `HSN ${row.hsnCode}` : ""}
                        {row.hsnCode && row.expDate ? " · " : ""}
                        {row.expDate ? `Exp ${row.expDate}` : ""}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {row.pack || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {row.batch || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-700">
                      {row.qty}
                      {row.free > 0 ? (
                        <span className="block text-xs text-emerald-700">
                          +{row.free} free
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-600">
                      {row.units === null ? "—" : row.units}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-600">
                      {formatMoney(row.rate)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium text-slate-800">
                      {formatMoney(row.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-100 px-6 py-3 text-sm">
          <span className="text-slate-500">
            {state.rows.length} line{state.rows.length === 1 ? "" : "s"}
          </span>
          <span className="font-semibold text-slate-900">
            {formatMoney(total)}
          </span>
        </div>
      </dialog>
    </>
  );
}
