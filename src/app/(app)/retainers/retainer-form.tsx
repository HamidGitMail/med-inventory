"use client";

import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { Save } from "lucide-react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote, Select } from "@/components/ui/form-controls";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { QuickAddModal } from "@/components/ui/quick-add-modal";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { dateInput, formatMoney } from "@/lib/utils";
import { quickAddAccount, searchAccounts } from "../quick-add-actions";
import { retainerAccountBalance, retainerOpenDocuments, saveRetainerAction, type FormState } from "./actions";

type Doc = { doc_id: string; doc_number: string; doc_date: string; doc_amount: number; balance: number };

const KIND_LABEL: Record<string, string> = { RECEIVE: "Receive retainer (credit balance)", APPLY: "Apply retainer to invoices (debit balance)", REFUND: "Refund retainer to customer (debit balance)" };

const schema = yup.object({
  kind: yup.string().oneOf(["RECEIVE", "APPLY", "REFUND"]).required(),
  accountId: yup.string().trim().required("Choose a customer"),
  amount: yup.string().required("Amount is required").test("positive", "Amount must be greater than 0", (v) => Number(v) > 0),
  date: yup.string().required("Date is required"),
  receiptNo: yup.string().max(50, "Reference is too long"),
  memo: yup.string().max(500, "Memo is too long"),
  allocations: yup.string(),
});

type Values = yup.InferType<typeof schema>;

export function RetainerForm({ accounts, initialDocs }: { accounts: { id: string; name: string; code: string }[]; initialDocs: Doc[] }) {
  const [state, formAction] = useActionState<FormState, FormData>(saveRetainerAction, { status: "idle" });

  const form = useServerForm<Values>({
    initialValues: {
      kind: "RECEIVE",
      accountId: accounts[0]?.id ?? "",
      amount: "0",
      date: dateInput(new Date()),
      receiptNo: "",
      memo: "",
      allocations: "[]",
    },
    validationSchema: schema,
    action: formAction,
    state,
  });

  const [localAccounts, setLocalAccounts] = useState(accounts);
  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [addAccountSearch, setAddAccountSearch] = useState("");

  const [available, setAvailable] = useState<number>(0);
  const [docs, setDocs] = useState<Doc[]>(initialDocs);
  const [applied, setApplied] = useState<Record<string, string>>({});
  const [loadingDocs, startDocs] = useTransition();

  const accountId = form.values.accountId;
  const kind = form.values.kind as "RECEIVE" | "APPLY" | "REFUND";

  useEffect(() => {
    if (!accountId) return;
    startDocs(async () => {
      const [rows, bal] = await Promise.all([retainerOpenDocuments(accountId), retainerAccountBalance(accountId)]);
      setDocs(rows.map((row) => ({ doc_id: row.doc_id, doc_number: row.doc_number, doc_date: dateInput(row.doc_date), doc_amount: Number(row.doc_amount), balance: Number(row.balance) })));
      setApplied({});
      setAvailable(Number(bal || 0));
    });
  }, [accountId]);

  const payAmount = Number(form.values.amount || 0);

  useEffect(() => {
    if (kind !== "APPLY" || docs.length === 0) return;
    let remaining = payAmount;
    const next: Record<string, string> = {};
    for (const doc of docs) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, doc.balance);
      next[doc.doc_id] = String(Math.round(take * 100) / 100);
      remaining -= take;
    }
    setApplied(next);
  }, [kind, payAmount, docs]);

  const allocations = useMemo(() => docs.map((doc) => ({ docId: doc.doc_id, amount: Number(applied[doc.doc_id] ?? 0) })).filter((l) => l.amount > 0), [docs, applied]);
  const allocated = allocations.reduce((s, l) => s + l.amount, 0);

  useEffect(() => {
    form.setFieldValue("allocations", JSON.stringify(kind === "REFUND" ? [] : allocations));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allocations, kind]);
  const showDocs = kind !== "REFUND";
  const canAllocate = kind === "APPLY" || kind === "RECEIVE";
  const overAllocated = allocated > payAmount + 0.01;
  const exceedsAvailable = kind !== "RECEIVE" && payAmount > available + 0.005;

  return (
    <>
    <AppForm form={form} className="space-y-4">
      <RequiredFieldsNote />
      <input type="hidden" name="allocations" value={JSON.stringify(kind === "REFUND" ? [] : allocations)} />
      <Field label="Transaction type" htmlFor="kind" error={fieldError(form, "kind")} required data-guide="retainers-form-type-account">
        <Select {...bind(form, "kind")}>
          {Object.entries(KIND_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
      </Field>
      <Field label="Customer" htmlFor="accountId" error={fieldError(form, "accountId")} required>
        <SearchableSelect {...bind(form, "accountId")} placeholder="Search customer..." options={localAccounts.map((a) => ({ value: a.id, label: a.name, detail: a.code }))} onChange={(e) => { form.handleChange(e); if (!e.target.value) { setDocs([]); setApplied({}); setAvailable(0); } }} onAdd={(q) => { setAddAccountSearch(q); setAddAccountOpen(true); }} addLabel="Add customer" onSearch={async (q) => { const r = await searchAccounts("customer", q); return r.map((a) => ({ value: a.id, label: a.name, detail: a.code })); }} />
      </Field>
      <div className="rounded-[var(--radius-sm)] border border-[var(--color-teal)]/30 bg-[var(--color-teal)]/10 px-4 py-3 text-sm">
        <div className="flex items-center justify-between"><span className="font-medium text-[var(--text)]">Available retainer balance</span><span className="text-lg font-semibold tabular-nums text-[var(--color-teal)]">{formatMoney(available)}</span></div>
        <p className="mt-1 text-xs text-[var(--color-teal)]">Receive credits (+). Apply/Refund debits (-) and cannot exceed available balance.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={kind === "APPLY" ? "Amount to apply (from retainer)" : kind === "REFUND" ? "Amount to refund" : "Amount received as retainer"} htmlFor="amount" error={fieldError(form, "amount")}>
          <Input {...bind(form, "amount")} type="number" step="0.01" min="0.01" />
        </Field>
        <Field label="Date" htmlFor="date" error={fieldError(form, "date")} required>
          <Input {...bind(form, "date")} type="date" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Reference / receipt no." htmlFor="receiptNo" error={fieldError(form, "receiptNo")}><Input {...bind(form, "receiptNo")} placeholder="Optional" maxLength={50} /></Field>
        <Field label="Memo" htmlFor="memo" error={fieldError(form, "memo")}><Input {...bind(form, "memo")} placeholder="Optional notes" maxLength={500} /></Field>
      </div>

      {showDocs ? (
        <div className="rounded-[var(--radius-sm)] border border-[var(--border)]" data-guide="retainers-apply-docs">
          <div className="border-b border-[var(--border)] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {loadingDocs ? "Loading open invoices..." : kind === "APPLY" ? "Apply retainer to open invoices (required)" : "Optionally apply part of this receipt to open invoices"}
          </div>
          {docs.length === 0 ? <p className="px-3 py-4 text-sm text-[var(--text-muted)]">No open invoices for this customer.</p> : (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="border-b border-[var(--border)] text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="px-3 py-2 font-semibold">Invoice</th><th className="px-3 py-2 text-right font-semibold">Balance</th><th className="px-3 py-2 text-right font-semibold">Apply</th></tr></thead>
              <tbody className="divide-y divide-[var(--border)]">{docs.map((doc) => (
                <tr key={doc.doc_id}>
                  <td className="px-3 py-2"><div className="font-medium text-[var(--text)]">#{doc.doc_number}</div><div className="text-xs text-[var(--text-muted)]">{doc.doc_date}</div></td>
                  <td className="px-3 py-2 text-right text-[var(--text)]">{formatMoney(doc.balance)}</td>
                  <td className="px-3 py-2"><Input type="number" step="0.01" min="0" max={doc.balance} value={applied[doc.doc_id] ?? ""} onChange={(e) => { const v = e.currentTarget.value; setApplied((c) => ({ ...c, [doc.doc_id]: v })); }} className="ml-auto w-28" aria-label={`Apply to ${doc.doc_number}`} disabled={!canAllocate} /></td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </div>
      ) : <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">Refund pays retainer back to the customer and reduces the available retainer balance. It does not apply to invoices.</p>}

      <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm" data-guide="retainers-save">
        <div className="flex justify-between"><span className="text-[var(--text-muted)]">Amount</span><span className="font-medium">{formatMoney(payAmount)}</span></div>
        {showDocs ? <div className="flex justify-between"><span className="text-[var(--text-muted)]">Applied to invoices</span><span className="font-medium">{formatMoney(allocated)}</span></div> : null}
        {showDocs && kind === "RECEIVE" ? <div className="flex justify-between"><span className="text-[var(--text-muted)]">To retainer</span><span className="font-medium">{formatMoney(Math.max(payAmount - allocated, 0))}</span></div> : null}
        <div className="flex justify-between"><span className="text-[var(--text-muted)]">Balance effect</span><span className={kind === "RECEIVE" ? "font-semibold text-[var(--color-teal)]" : "font-semibold text-rose-700"}>
          {kind === "RECEIVE" ? `+${formatMoney(Math.max(payAmount - allocated, 0))} credited` : `-${formatMoney(payAmount)} debited`}
        </span></div>
      </div>
      {overAllocated ? <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">Allocated amount exceeds the transaction amount.</p> : null}
      {exceedsAvailable ? <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">Amount exceeds available retainer balance.</p> : null}
      {state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <Button type="submit" disabled={form.isSubmitting || !form.isValid || overAllocated || exceedsAvailable}><Save size={16} /> {form.isSubmitting ? "Saving..." : "Save retainer transaction"}</Button>
    </AppForm>

    <QuickAddModal
      open={addAccountOpen}
      onClose={() => setAddAccountOpen(false)}
      title="Quick add customer"
      fields={[
        { name: "name", label: "Name", required: true, placeholder: "Customer name", defaultValue: addAccountSearch },
        { name: "phone", label: "Phone", placeholder: "Mobile number" },
      ]}
      onSave={async (vals) => {
        const res = await quickAddAccount({ type: "CUSTOMER", name: vals.name, phone: vals.phone });
        if (!res.ok) return res.message;
        setLocalAccounts((prev) => [...prev, { id: res.id, name: res.name, code: res.code ?? "" }]);
        form.handleChange({ target: { name: "accountId", value: res.id } });
        return null;
      }}
    />
    </>
  );
}
