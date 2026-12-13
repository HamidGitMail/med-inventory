"use client";

import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { submitFormAction } from "@/lib/form-action";
import { Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { formatMoney } from "@/lib/utils";
import { paymentMethodLabel } from "@/lib/validation";

import { paymentOpenDocuments, savePayment, type FormState } from "./actions";

type Doc = {
  doc_id: string;
  doc_number: string;
  doc_date: string;
  doc_amount: number;
  balance: number;
};

export function PaymentForm({
  kind,
  accounts,
  initialDocs,
  initialAccountId,
  initialDocId,
}: {
  kind: "customer" | "distributor";
  accounts: { id: string; name: string; code: string }[];
  initialDocs: Doc[];
  initialAccountId?: string;
  initialDocId?: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    savePayment,
    { status: "idle" }
  );
  const [accountId, setAccountId] = useState(initialAccountId || accounts[0]?.id || "");
  // The page already loaded the first account's documents, so start from them
  // and only fetch when the account actually changes.
  const initialTarget = initialDocId
    ? initialDocs.find((doc) => doc.doc_id === initialDocId)
    : undefined;
  const [amount, setAmount] = useState(
    initialTarget ? String(initialTarget.balance) : "0"
  );
  const [docs, setDocs] = useState<Doc[]>(initialDocs);
  const [applied, setApplied] = useState<Record<string, string>>(
    initialTarget ? { [initialTarget.doc_id]: String(initialTarget.balance) } : {}
  );
  const [loadingDocs, startDocs] = useTransition();
  const loadedAccount = useRef(initialAccountId || accounts[0]?.id || "");

  useEffect(() => {
    if (!accountId) return;
    // Mount: the server already supplied this account's open documents.
    if (loadedAccount.current === accountId) return;
    loadedAccount.current = accountId;
    startDocs(async () => {
      const rows = await paymentOpenDocuments(kind, accountId);
      const mapped = rows.map((row) => ({
        doc_id: row.doc_id,
        doc_number: row.doc_number,
        doc_date: new Date(row.doc_date).toISOString().slice(0, 10),
        doc_amount: Number(row.doc_amount),
        balance: Number(row.balance),
      }));
      setDocs(mapped);
      const target = initialDocId
        ? mapped.find((doc) => doc.doc_id === initialDocId)
        : undefined;
      if (target) {
        // A Pay link from a bill or invoice fills the whole open balance.
        setApplied({ [target.doc_id]: String(target.balance) });
        setAmount(String(target.balance));
      } else {
        setApplied({});
        setAmount("0");
      }
    });
  }, [accountId, kind, initialDocId]);

  const allocations = useMemo(
    () =>
      docs
        .map((doc) => ({ docId: doc.doc_id, amount: Number(applied[doc.doc_id] ?? 0) }))
        .filter((line) => line.amount > 0),
    [docs, applied]
  );

  const allocated = allocations.reduce((sum, line) => sum + line.amount, 0);
  const unused = Math.max(Number(amount || 0) - allocated, 0);

  return (
    <form onSubmit={submitFormAction(formAction)} className="space-y-4">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="allocations" value={JSON.stringify(allocations)} />

      <Field label={kind === "customer" ? "Customer" : "Distributor"} htmlFor="accountId" error={state.errors?.accountId}>
        <Select id="accountId" name="accountId" value={accountId} onChange={(e) => { const value = e.currentTarget.value; setAccountId(value); if (!value) { setDocs([]); setApplied({}); } }} required>
          <option value="">Choose an account...</option>
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name} ({account.code})
            </option>
          ))}
        </Select>
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount" htmlFor="amount" error={state.errors?.amount}>
          <Input id="amount" name="amount" type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.currentTarget.value)} required />
        </Field>
        <Field label="Payment date" htmlFor="paymentDate">
          <Input id="paymentDate" name="paymentDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Method" htmlFor="payMethod">
          <Select id="payMethod" name="payMethod" defaultValue="1">
            {Object.entries(paymentMethodLabel).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Receipt no." htmlFor="receiptNo">
          <Input id="receiptNo" name="receiptNo" placeholder="Optional" />
        </Field>
      </div>

      <Field label="Memo" htmlFor="memo">
        <Textarea id="memo" name="memo" placeholder="Optional notes" />
      </Field>

      <div className="rounded-xl border border-slate-200">
        <div className="border-b border-slate-200 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          {loadingDocs ? "Loading open documents..." : "Apply to open documents"}
        </div>
        {docs.length === 0 ? (
          <p className="px-3 py-4 text-sm text-slate-500">No open {kind === "customer" ? "invoices" : "bills"} for this account.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="px-3 py-2 font-semibold">Doc</th>
                  <th className="px-3 py-2 text-right font-semibold">Balance</th>
                  <th className="px-3 py-2 text-right font-semibold">Apply</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {docs.map((doc) => (
                  <tr key={doc.doc_id}>
                    <td className="px-3 py-2">
                      <div className="font-medium text-slate-800">#{doc.doc_number}</div>
                      <div className="text-xs text-slate-500">{doc.doc_date}</div>
                    </td>
                    <td className="px-3 py-2 text-right text-slate-600">{formatMoney(doc.balance)}</td>
                    <td className="px-3 py-2">
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        max={doc.balance}
                        value={applied[doc.doc_id] ?? ""}
                        onChange={(e) => {
                          const value = e.currentTarget.value;
                          setApplied((current) => ({ ...current, [doc.doc_id]: value }));
                        }}
                        className="ml-auto w-28"
                        aria-label={`Apply to ${doc.doc_number}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
        <div className="flex justify-between"><span className="text-slate-500">Allocated</span><span className="font-medium">{formatMoney(allocated)}</span></div>
        <div className="flex justify-between"><span className="text-slate-500">Unallocated (must be 0 — use Retainers/Credits for balance)</span><span className={unused > 0 ? "font-semibold text-amber-700" : "font-medium"}>{formatMoney(unused)}</span></div>
      </div>

      {state.message ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p>
      ) : null}

      <Button type="submit" disabled={pending}>
        <Save size={16} /> {pending ? "Saving..." : "Save payment"}
      </Button>
    </form>
  );
}



