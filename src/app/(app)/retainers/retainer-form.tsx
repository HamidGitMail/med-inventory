"use client";

import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { submitFormAction } from "@/lib/form-action";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { formatMoney } from "@/lib/utils";
import { retainerAccountBalance, retainerOpenDocuments, saveRetainerAction, type FormState } from "./actions";

type Doc = { doc_id: string; doc_number: string; doc_date: string; doc_amount: number; balance: number };

const KIND_LABEL: Record<string, string> = { RECEIVE: "Receive retainer (credit balance)", APPLY: "Apply retainer to invoices (debit balance)", REFUND: "Refund retainer to customer (debit balance)" };

export function RetainerForm({ accounts, initialDocs }: { accounts: { id: string; name: string; code: string }[]; initialDocs: Doc[] }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(saveRetainerAction, { status: "idle" });
  const [kind, setKind] = useState<"RECEIVE" | "APPLY" | "REFUND">("RECEIVE");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [amount, setAmount] = useState("0");
  const [available, setAvailable] = useState<number>(0);
  const [docs, setDocs] = useState<Doc[]>(initialDocs);
  const [applied, setApplied] = useState<Record<string, string>>({});
  const [loadingDocs, startDocs] = useTransition();

  useEffect(() => {
    if (!accountId) return;
    startDocs(async () => {
      const [rows, bal] = await Promise.all([retainerOpenDocuments(accountId), retainerAccountBalance(accountId)]);
      setDocs(rows.map((row) => ({ doc_id: row.doc_id, doc_number: row.doc_number, doc_date: new Date(row.doc_date).toISOString().slice(0, 10), doc_amount: Number(row.doc_amount), balance: Number(row.balance) })));
      setApplied({});
      setAvailable(Number(bal || 0));
    });
  }, [accountId]);

  const allocations = useMemo(() => docs.map((doc) => ({ docId: doc.doc_id, amount: Number(applied[doc.doc_id] ?? 0) })).filter((l) => l.amount > 0), [docs, applied]);
  const allocated = allocations.reduce((s, l) => s + l.amount, 0);
  const showDocs = kind !== "REFUND";
  const canAllocate = kind === "APPLY" || kind === "RECEIVE";
  // APPLY is driven by the sum of allocations, so derive it instead of syncing state in an effect.
  const effectiveAmount = kind === "APPLY" ? String(allocated || 0) : amount;

  return (
    <form onSubmit={submitFormAction(formAction)} className="space-y-4">
      <input type="hidden" name="allocations" value={JSON.stringify(kind === "REFUND" ? [] : allocations)} />
      <Field label="Transaction type" htmlFor="kind">
        <Select id="kind" name="kind" value={kind} onChange={(e) => setKind(e.currentTarget.value as "RECEIVE" | "APPLY" | "REFUND")}>
          {Object.entries(KIND_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
      </Field>
      <Field label="Customer" htmlFor="accountId" error={state.errors?.accountId}>
        <Select id="accountId" name="accountId" value={accountId} onChange={(e) => { const value = e.currentTarget.value; setAccountId(value); if (!value) { setDocs([]); setApplied({}); setAvailable(0); } }} required>
          <option value="">Choose a customer...</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.code})</option>)}
        </Select>
      </Field>
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm">
        <div className="flex items-center justify-between"><span className="font-medium text-emerald-900">Available retainer balance</span><span className="text-lg font-semibold tabular-nums text-emerald-800">{formatMoney(available)}</span></div>
        <p className="mt-1 text-xs text-emerald-700">Receive credits (+). Apply/Refund debits (-) and cannot exceed available balance.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={kind === "APPLY" ? "Amount to apply (from retainer)" : kind === "REFUND" ? "Amount to refund" : "Amount received as retainer"} htmlFor="amount" error={state.errors?.amount}>
          <Input id="amount" name="amount" type="number" step="0.01" min="0.01" value={effectiveAmount} onChange={(e) => setAmount(e.currentTarget.value)} readOnly={kind === "APPLY"} required />
        </Field>
        <Field label="Date" htmlFor="date">
          <Input id="date" name="date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Reference / receipt no." htmlFor="receiptNo"><Input id="receiptNo" name="receiptNo" placeholder="Optional" /></Field>
        <Field label="Memo" htmlFor="memo"><Input id="memo" name="memo" placeholder="Optional notes" /></Field>
      </div>

      {showDocs ? (
        <div className="rounded-xl border border-slate-200">
          <div className="border-b border-slate-200 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            {loadingDocs ? "Loading open invoices..." : kind === "APPLY" ? "Apply retainer to open invoices (required)" : "Optionally apply part of this receipt to open invoices"}
          </div>
          {docs.length === 0 ? <p className="px-3 py-4 text-sm text-slate-500">No open invoices for this customer.</p> : (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-wider text-slate-500"><th className="px-3 py-2 font-semibold">Invoice</th><th className="px-3 py-2 text-right font-semibold">Balance</th><th className="px-3 py-2 text-right font-semibold">Apply</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{docs.map((doc) => (
                <tr key={doc.doc_id}>
                  <td className="px-3 py-2"><div className="font-medium text-slate-800">#{doc.doc_number}</div><div className="text-xs text-slate-500">{doc.doc_date}</div></td>
                  <td className="px-3 py-2 text-right text-slate-600">{formatMoney(doc.balance)}</td>
                  <td className="px-3 py-2"><Input type="number" step="0.01" min="0" max={doc.balance} value={applied[doc.doc_id] ?? ""} onChange={(e) => setApplied((c) => ({ ...c, [doc.doc_id]: e.currentTarget.value }))} className="ml-auto w-28" aria-label={`Apply to ${doc.doc_number}`} disabled={!canAllocate} /></td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </div>
      ) : <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">Refund pays retainer back to the customer and reduces the available retainer balance. It does not apply to invoices.</p>}

      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
        <div className="flex justify-between"><span className="text-slate-500">Amount</span><span className="font-medium">{formatMoney(Number(effectiveAmount || 0))}</span></div>
        {showDocs ? <div className="flex justify-between"><span className="text-slate-500">Applied to invoices</span><span className="font-medium">{formatMoney(allocated)}</span></div> : null}
        <div className="flex justify-between"><span className="text-slate-500">Balance effect</span><span className={kind === "RECEIVE" ? "font-semibold text-emerald-700" : "font-semibold text-rose-700"}>
          {kind === "RECEIVE" ? `+${formatMoney(Math.max(Number(effectiveAmount || 0) - allocated, 0))} credited` : `-${formatMoney(Number(effectiveAmount || 0))} debited`}
        </span></div>
      </div>
      {state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <Button type="submit" disabled={pending}><Save size={16} /> {pending ? "Saving..." : "Save retainer transaction"}</Button>
    </form>
  );
}


