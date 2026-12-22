"use client";

import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Save } from "lucide-react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote, Select, Textarea } from "@/components/ui/form-controls";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { formatMoney } from "@/lib/utils";
import { paymentMethodLabel } from "@/lib/validation";

import { paymentOpenDocuments, savePayment, type FormState } from "./actions";

type Doc = { doc_id: string; doc_number: string; doc_date: string; doc_amount: number; balance: number };

type SplitMode = { method: string; amount: string };

const schema = yup.object({
  kind: yup.string().oneOf(["customer", "distributor"]).required(),
  accountId: yup.string().trim().required("Choose an account"),
  amount: yup.string().required("Amount is required").test("positive-or-credit", "Amount or credit must be greater than 0", function (v) {
    const useCredit = this.parent.useCredit === "true";
    const creditAmount = Number(this.parent.creditAmount || 0);
    return Number(v) > 0 || (useCredit && creditAmount > 0);
  }),
  paymentDate: yup.string().required("Payment date is required"),
  payMethod: yup.string().required("Select a payment method"),
  receiptNo: yup.string().max(50, "Receipt no. is too long"),
  memo: yup.string().max(500, "Memo is too long"),
  allocations: yup.string(),
  paymentModes: yup.string(),
  useCredit: yup.string(),
  creditAmount: yup.string(),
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
      paymentDate: new Date().toISOString().slice(0, 10),
      payMethod: "1",
      receiptNo: "",
      memo: "",
      allocations: "[]",
      paymentModes: "[]",
      useCredit: "false",
      creditAmount: "0",
    },
    validationSchema: schema,
    action: formAction,
    state,
  });

  const selectedAccount = accounts.find((a) => a.id === form.values.accountId);
  const availableCredit = selectedAccount?.creditBalance ?? 0;
  const [useCredit, setUseCredit] = useState(false);
  const [creditAmountStr, setCreditAmountStr] = useState("0");
  const creditAmount = useCredit ? Math.min(Number(creditAmountStr || 0), availableCredit) : 0;

  useEffect(() => {
    form.setFieldValue("useCredit", useCredit ? "true" : "false");
    form.setFieldValue("creditAmount", String(creditAmount));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useCredit, creditAmount]);

  useEffect(() => {
    if (useCredit && availableCredit > 0) {
      setCreditAmountStr(String(availableCredit));
    } else {
      setCreditAmountStr("0");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useCredit, availableCredit]);

  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splits, setSplits] = useState<SplitMode[]>([{ method: "1", amount: "" }]);

  const splitModes = useMemo(
    () => splits.map((s) => ({ method: Number(s.method), amount: Number(s.amount || 0) })).filter((s) => s.amount > 0),
    [splits]
  );
  const splitTotal = splitModes.reduce((s, m) => s + m.amount, 0);

  useEffect(() => {
    form.setFieldValue("paymentModes", splitEnabled ? JSON.stringify(splitModes) : "[]");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splitEnabled, splitModes]);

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
      const rows = await paymentOpenDocuments(kind, accountId);
      const mapped = rows.map((row) => ({
        doc_id: row.doc_id,
        doc_number: row.doc_number,
        doc_date: new Date(row.doc_date).toISOString().slice(0, 10),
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
  const totalFunds = paymentAmount + creditAmount;
  const unused = Math.max(paymentAmount - allocated, 0);
  const overAllocated = allocated > totalFunds + 0.01;

  return (
    <AppForm form={form} className="space-y-4">
      <RequiredFieldsNote />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="allocations" value={JSON.stringify(allocations)} />
      <input type="hidden" name="paymentModes" value={splitEnabled ? JSON.stringify(splitModes) : "[]"} />
      <input type="hidden" name="useCredit" value={useCredit ? "true" : "false"} />
      <input type="hidden" name="creditAmount" value={String(creditAmount)} />

      <Field label={kind === "customer" ? "Customer" : "Distributor"} htmlFor="accountId" error={fieldError(form, "accountId")} required data-guide="payments-form-account">
        <Select
          {...bind(form, "accountId")}
          onChange={(e) => {
            form.handleChange(e);
            const value = e.currentTarget.value;
            if (!value) { setDocs([]); setApplied({}); }
            setUseCredit(false);
          }}
        >
          <option value="">Choose an account...</option>
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>{account.name} ({account.code})</option>
          ))}
        </Select>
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

      <label className="flex items-center gap-2 text-sm text-[var(--text)]">
        <input type="checkbox" checked={splitEnabled} onChange={(e) => setSplitEnabled(e.currentTarget.checked)} className="rounded border-[var(--border)]" />
        Split across payment methods
      </label>

      {splitEnabled ? (
        <div className="space-y-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Split breakdown</p>
          {splits.map((split, i) => (
            <div key={i} className="flex items-center gap-2">
              <Select value={split.method} onChange={(e) => { const v = e.currentTarget.value; setSplits((p) => p.map((s, j) => j === i ? { ...s, method: v } : s)); }} className="w-36">
                {Object.entries(paymentMethodLabel).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </Select>
              <Input type="number" step="0.01" min="0" value={split.amount} onChange={(e) => { const v = e.currentTarget.value; setSplits((p) => p.map((s, j) => j === i ? { ...s, amount: v } : s)); }} placeholder="Amount" className="w-28" />
              {splits.length > 1 ? (
                <button type="button" onClick={() => setSplits((p) => p.filter((_, j) => j !== i))} className="text-xs text-rose-600 hover:underline">Remove</button>
              ) : null}
            </div>
          ))}
          <button type="button" onClick={() => setSplits((p) => [...p, { method: "1", amount: "" }])} className="text-xs font-medium text-[var(--color-teal)] hover:underline">+ Add method</button>
          {splitTotal > 0 && Math.abs(splitTotal - Number(form.values.amount || 0)) > 0.01 ? (
            <p className="text-xs font-medium text-amber-700">Split total ({formatMoney(splitTotal)}) does not match payment amount ({formatMoney(form.values.amount)})</p>
          ) : null}
        </div>
      ) : null}

      <Field label="Memo" htmlFor="memo" error={fieldError(form, "memo")}>
        <Textarea {...bind(form, "memo")} placeholder="Optional notes" maxLength={500} />
      </Field>

      {availableCredit > 0 ? (
        <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <label className="flex items-center gap-2 text-sm text-[var(--text)]">
            <input type="checkbox" checked={useCredit} onChange={(e) => setUseCredit(e.currentTarget.checked)} className="rounded border-[var(--border)]" />
            Use available {kind === "customer" ? "retainer" : "credit"}: <span className="font-semibold text-[var(--color-teal)]">{formatMoney(availableCredit)}</span>
          </label>
          {useCredit ? (
            <div className="mt-2 flex items-center gap-2">
              <label className="text-xs text-[var(--text-muted)]">Amount to use:</label>
              <Input type="number" step="0.01" min="0" max={availableCredit} value={creditAmountStr} onChange={(e) => setCreditAmountStr(e.currentTarget.value)} className="w-32" />
              <button type="button" className="text-xs text-[var(--color-teal)] hover:underline" onClick={() => setCreditAmountStr(String(availableCredit))}>Use all</button>
            </div>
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
                let remaining = totalFunds;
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
        {creditAmount > 0 ? (
          <div className="flex justify-between"><span className="text-[var(--text-muted)]">From {kind === "customer" ? "retainer" : "credit"}</span><span className="font-medium text-[var(--color-teal)]">{formatMoney(creditAmount)}</span></div>
        ) : null}
        {creditAmount > 0 ? (
          <div className="flex justify-between border-t border-[var(--border)] pt-1 mt-1"><span className="text-[var(--text-muted)]">Total funds</span><span className="font-semibold">{formatMoney(totalFunds)}</span></div>
        ) : null}
        <div className="flex justify-between"><span className="text-[var(--text-muted)]">Applied to documents</span><span className="font-medium">{formatMoney(allocated)}</span></div>
        <div className="flex justify-between border-t border-[var(--border)] pt-1 mt-1"><span className="text-[var(--text-muted)]">To {kind === "customer" ? "retainer" : "credit"}</span><span className={unused > 0 ? "font-semibold text-amber-700" : "font-medium"}>{formatMoney(unused)}</span></div>
      </div>

      {overAllocated ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">Allocation exceeds the {creditAmount > 0 ? "total funds" : "payment amount"}</p> : null}
      {state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}

      <Button type="submit" disabled={form.isSubmitting || !form.isValid || overAllocated}>
        <Save size={16} /> {form.isSubmitting ? "Saving..." : "Save payment"}
      </Button>
    </AppForm>
  );
}
