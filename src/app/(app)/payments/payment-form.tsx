"use client";

import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Save } from "lucide-react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote, Select, Textarea } from "@/components/ui/form-controls";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { QuickAddModal } from "@/components/ui/quick-add-modal";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { dateInput, formatMoney } from "@/lib/utils";
import { paymentMethodLabel } from "@/lib/validation";
import { quickAddAccount, searchAccounts } from "../quick-add-actions";

import { paymentAccountBalance, paymentOpenDocuments, savePayment, type FormState } from "./actions";

type Doc = { doc_id: string; doc_number: string; doc_date: string; doc_amount: number; balance: number };

const schema = yup.object({
  kind: yup.string().oneOf(["customer", "distributor"]).required(),
  accountId: yup.string().trim().required("Choose an account"),
  amount: yup.string().required("Amount is required").test("positive", "Amount must be greater than 0", (v) => Number(v) > 0),
  paymentDate: yup.string().required("Payment date is required"),
  payMethod: yup.string().required("Select a payment method"),
  receiptNo: yup.string().max(50, "Receipt no. is too long"),
  memo: yup.string().max(500, "Memo is too long"),
  allocations: yup.string(),
});

type Values = yup.InferType<typeof schema>;

export function PaymentForm({
  kind,
  accounts,
  initialDocs,
  initialAccountId,
  initialDocId,
}: {
  kind: "customer" | "distributor";
  accounts: { id: string; name: string; code: string; creditBalance: number }[];
  initialDocs: Doc[];
  initialAccountId?: string;
  initialDocId?: string;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(savePayment, { status: "idle" });
  const initialTarget = initialDocId ? initialDocs.find((doc) => doc.doc_id === initialDocId) : undefined;

  const form = useServerForm<Values>({
    initialValues: {
      kind,
      accountId: initialAccountId || accounts[0]?.id || "",
      amount: initialTarget ? String(initialTarget.balance) : "0",
      paymentDate: dateInput(new Date()),
      payMethod: "1",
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

  const [availableCredit, setAvailableCredit] = useState(() => {
    const sel = accounts.find((a) => a.id === (initialAccountId || accounts[0]?.id));
    return sel?.creditBalance ?? 0;
  });
  const isRefund = form.values.payMethod === "3";
  const refundExceedsCredit = isRefund && Number(form.values.amount || 0) > availableCredit + 0.005;

  const [docs, setDocs] = useState<Doc[]>(initialDocs);
  const [applied, setApplied] = useState<Record<string, string>>(
    initialTarget ? { [initialTarget.doc_id]: String(initialTarget.balance) } : {}
  );
  const [loadingDocs, startDocs] = useTransition();
  const loadedAccount = useRef(initialAccountId || accounts[0]?.id || "");
  const accountId = form.values.accountId;

  useEffect(() => {
    if (!accountId) return;
    if (loadedAccount.current === accountId) return;
    loadedAccount.current = accountId;
    startDocs(async () => {
      const [rows, bal] = await Promise.all([
        paymentOpenDocuments(kind, accountId),
        paymentAccountBalance(kind, accountId),
      ]);
      setAvailableCredit(bal);
      const mapped = rows.map((row) => ({
        doc_id: row.doc_id,
        doc_number: row.doc_number,
        doc_date: dateInput(row.doc_date),
        doc_amount: Number(row.doc_amount),
        balance: Number(row.balance),
      }));
      setDocs(mapped);
      const target = initialDocId ? mapped.find((doc) => doc.doc_id === initialDocId) : undefined;
      if (target) {
        setApplied({ [target.doc_id]: String(target.balance) });
        form.setFieldValue("amount", String(target.balance));
      } else {
        setApplied({});
        form.setFieldValue("amount", "0");
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, kind, initialDocId]);

  const allocations = useMemo(
    () => docs.map((doc) => ({ docId: doc.doc_id, amount: Number(applied[doc.doc_id] ?? 0) })).filter((line) => line.amount > 0),
    [docs, applied]
  );
  const allocated = allocations.reduce((sum, line) => sum + line.amount, 0);

  useEffect(() => {
    form.setFieldValue("allocations", JSON.stringify(allocations));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allocations]);
  const paymentAmount = Number(form.values.amount || 0);
  const unused = Math.max(paymentAmount - allocated, 0);
  const overAllocated = allocated > paymentAmount + 0.01;

  return (
    <>
    <AppForm form={form} className="space-y-4">
      <RequiredFieldsNote />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="allocations" value={JSON.stringify(allocations)} />

      <Field label={kind === "customer" ? "Customer" : "Distributor"} htmlFor="accountId" error={fieldError(form, "accountId")} required data-guide="payments-form-account">
        <SearchableSelect
          {...bind(form, "accountId")}
          placeholder="Search account..."
          options={localAccounts.map((a) => ({ value: a.id, label: a.name, detail: a.code }))}
          onChange={(e) => {
            form.handleChange(e);
            if (!e.target.value) { setDocs([]); setApplied({}); }
          }}
          onAdd={(q) => { setAddAccountSearch(q); setAddAccountOpen(true); }}
          addLabel={kind === "customer" ? "Add customer" : "Add distributor"}
          onSearch={async (q) => { const r = await searchAccounts(kind, q); return r.map((a) => ({ value: a.id, label: a.name, detail: a.code })); }}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount" htmlFor="amount" error={fieldError(form, "amount")} required hint="Must be greater than 0">
          <Input {...bind(form, "amount")} type="number" step="0.01" min="0.01" />
        </Field>
        <Field label="Payment date" htmlFor="paymentDate" error={fieldError(form, "paymentDate")} required>
          <Input {...bind(form, "paymentDate")} type="date" />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Method" htmlFor="payMethod" error={fieldError(form, "payMethod")} required>
          <Select {...bind(form, "payMethod")}>
            {Object.entries(paymentMethodLabel).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Receipt no." htmlFor="receiptNo" error={fieldError(form, "receiptNo")}>
          <Input {...bind(form, "receiptNo")} placeholder="Optional" maxLength={50} />
        </Field>
      </div>

      <Field label="Memo" htmlFor="memo" error={fieldError(form, "memo")}>
        <Textarea {...bind(form, "memo")} placeholder="Optional notes" maxLength={500} />
      </Field>

      {availableCredit > 0 ? (
        <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <p className="text-sm text-[var(--text)]">
            Available {kind === "customer" ? "retainer" : "credit"}: <span className="font-semibold text-[var(--color-teal)]">{formatMoney(availableCredit)}</span>
          </p>
          {refundExceedsCredit ? (
            <p className="mt-1 text-xs font-medium text-rose-600">Insufficient balance. Reduce the refund amount.</p>
          ) : null}
        </div>
      ) : null}

      <div className="rounded-[var(--radius-sm)] border border-[var(--border)]" data-guide="payments-allocations">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {loadingDocs ? "Loading open documents..." : "Apply to open documents"}
          </span>
          {docs.length > 0 ? (
            <span className="flex gap-2">
              <button type="button" className="text-xs font-medium text-[var(--color-teal)] hover:underline" onClick={() => {
                let remaining = paymentAmount;
                const next: Record<string, string> = {};
                for (const doc of docs) {
                  if (remaining <= 0.005) break;
                  const take = Math.min(remaining, doc.balance);
                  next[doc.doc_id] = take.toFixed(2);
                  remaining = Math.round((remaining - take) * 100) / 100;
                }
                setApplied(next);
              }}>Auto apply</button>
              <button type="button" className="text-xs font-medium text-[var(--text-muted)] hover:underline" onClick={() => setApplied({})}>Clear</button>
            </span>
          ) : null}
        </div>
        {docs.length === 0 ? (
          <p className="px-3 py-4 text-sm text-[var(--text-muted)]">No open {kind === "customer" ? "invoices" : "bills"} for this account.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="px-3 py-2 font-semibold">Doc</th>
                  <th className="px-3 py-2 text-right font-semibold">Balance</th>
                  <th className="px-3 py-2 text-right font-semibold">Apply</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {docs.map((doc) => (
                  <tr key={doc.doc_id}>
                    <td className="px-3 py-2">
                      <div className="font-medium text-[var(--text)]">#{doc.doc_number}</div>
                      <div className="text-xs text-[var(--text-muted)]">{doc.doc_date}</div>
                    </td>
                    <td className="px-3 py-2 text-right text-[var(--text)]">{formatMoney(doc.balance)}</td>
                    <td className="px-3 py-2">
                      <Input type="number" step="0.01" min="0" max={doc.balance} value={applied[doc.doc_id] ?? ""} onChange={(e) => { const value = e.currentTarget.value; setApplied((current) => ({ ...current, [doc.doc_id]: value })); }} className="ml-auto w-28" aria-label={`Apply to ${doc.doc_number}`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm" data-guide="payments-totals-save">
        <div className="flex justify-between"><span className="text-[var(--text-muted)]">Payment amount</span><span className="font-medium">{formatMoney(paymentAmount)}</span></div>
        <div className="flex justify-between"><span className="text-[var(--text-muted)]">Applied to documents</span><span className="font-medium">{formatMoney(allocated)}</span></div>
        {!isRefund ? (
          <div className="flex justify-between border-t border-[var(--border)] pt-1 mt-1"><span className="text-[var(--text-muted)]">To {kind === "customer" ? "retainer" : "credit"}</span><span className={unused > 0 ? "font-semibold text-amber-700" : "font-medium"}>{formatMoney(unused)}</span></div>
        ) : null}
      </div>

      {overAllocated ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">Allocation exceeds the payment amount</p> : null}
      {state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}

      <Button type="submit" disabled={form.isSubmitting || !form.isValid || overAllocated || refundExceedsCredit}>
        <Save size={16} /> {form.isSubmitting ? "Saving..." : "Save payment"}
      </Button>
    </AppForm>

    <QuickAddModal
      open={addAccountOpen}
      onClose={() => setAddAccountOpen(false)}
      title={`Quick add ${kind}`}
      fields={[
        { name: "name", label: "Name", required: true, placeholder: `${kind === "customer" ? "Customer" : "Distributor"} name`, defaultValue: addAccountSearch },
        { name: "phone", label: "Phone", placeholder: "Mobile number" },
      ]}
      onSave={async (vals) => {
        const res = await quickAddAccount({ type: kind === "customer" ? "CUSTOMER" : "DISTRIBUTOR", name: vals.name, phone: vals.phone });
        if (!res.ok) return res.message;
        setLocalAccounts((prev) => [...prev, { id: res.id, name: res.name, code: res.code ?? "", creditBalance: 0 }]);
        form.handleChange({ target: { name: "accountId", value: res.id } });
        return null;
      }}
    />
    </>
  );
}
