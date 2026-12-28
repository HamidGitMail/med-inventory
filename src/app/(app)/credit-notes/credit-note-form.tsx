"use client";

import React from "react";
import Link from "next/link";
import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { Plus, Save, Trash2, X } from "lucide-react";
import { useIsMobile, MobileLineCard, MobileRow, MobileField, MobileAddLine } from "@/components/ui/mobile-line-editor";
import * as yup from "yup";

import { Button, buttonClasses } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote, Select, Textarea } from "@/components/ui/form-controls";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { QuickAddModal } from "@/components/ui/quick-add-modal";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { useLabels } from"@/components/labels-context";
import { dateInput, formatMoney } from "@/lib/utils";
import { paymentMethodLabel, tenderMethods } from "@/lib/validation";
import { quickAddAccount, searchAccounts } from "../quick-add-actions";
import { fetchCustomerReturnableLines, saveCustomerCreditNoteAction, type FormState } from "./actions";
import type { ReturnableLine } from "@/lib/procedures";

export type LineDraft = { itemName: string; pack: string; qty: string; totalUnits: string; batch: string; mrp: string; expDate: string; rate: string; discount: string; vat: string };
const empty: LineDraft = { itemName: "", pack: "", qty: "1", totalUnits: "", batch: "", mrp: "", expDate: "", rate: "", discount: "0", vat: "0" };
const keyOf = (item: string | null, batch: string | null) => `${(item ?? "").trim().toLowerCase()}|${(batch ?? "").trim().toUpperCase()}`;
const num = (v: string) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const round2 = (v: number) => Math.round(v * 100) / 100;

function lineAmounts(line: LineDraft) {
  const amount = round2(num(line.qty) * num(line.rate || line.mrp));
  const vat = round2((amount * num(line.vat)) / 100);
  const discount = round2(((amount + vat) * num(line.discount)) / 100);
  return { amount, vat, discount };
}

type NoteDefaults = { id: string; accountId: string; noteDate: string; memo: string | null; client: string | null; quick?: boolean; clientPhone?: string; clientAddress?: string } | null;

const schema = yup.object({
  id: yup.string(),
  quick: yup.string(),
  accountId: yup.string().when("quick", { is: (v: string) => v !== "on", then: (s) => s.trim().required("Choose a customer"), otherwise: (s) => s }),
  client: yup.string().when("quick", { is: "on", then: (s) => s.trim().required("Customer name is required"), otherwise: (s) => s.max(120) }),
  clientPhone: yup.string().when("quick", { is: "on", then: (s) => s.trim().required("Customer phone is required"), otherwise: (s) => s.max(30) }),
  clientAddress: yup.string().max(300),
  noteDate: yup.string().required("Date is required"),
  memo: yup.string().max(500, "Memo is too long"),
  payMethod: yup.string(),
  lines: yup.string(),
});

type Values = yup.InferType<typeof schema>;

export function CustomerCreditNoteForm({ note, lines, accounts, items, restrictions, history, nextNumber }: { note: NoteDefaults; lines: LineDraft[]; accounts: { id: string; name: string; code: string }[]; items: { name: string; pack: string | null }[]; restrictions: Record<string, string[]>; history: Record<string, string[]>; nextNumber: number }) {
  const labels = useLabels();
  const isMobile = useIsMobile();
  const [state, formAction] = useActionState<FormState, FormData>(saveCustomerCreditNoteAction, { status: "idle" });
  const [rows, setRows] = useState<LineDraft[]>(lines.length > 0 ? lines : [{ ...empty }]);
  const [quick, setQuick] = useState(Boolean(note?.quick));
  const [linesTouched, setLinesTouched] = useState(false);
  const [localAccounts, setLocalAccounts] = useState(accounts);
  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [addAccountSearch, setAddAccountSearch] = useState("");
  // Purchases of one customer; accountId records whose they are, so a stale list is never applied.
  const [purchases, setPurchases] = useState<{ accountId: string; lines: ReturnableLine[] }>({ accountId: "", lines: [] });
  const [, startFetch] = useTransition();

  const form = useServerForm<Values>({
    initialValues: {
      id: note?.id ?? "",
      quick: note?.quick ? "on" : "",
      accountId: note?.accountId ?? "",
      client: note?.client ?? "",
      clientPhone: note?.clientPhone ?? "",
      clientAddress: note?.clientAddress ?? "",
      noteDate: note?.noteDate ?? dateInput(new Date()),
      memo: note?.memo ?? "",
      payMethod: "1",
      lines: "[]",
    },
    validationSchema: schema,
    action: formAction,
    state,
  });

  const accountId = form.values.accountId;

  const noteId = note?.id ?? null;

  useEffect(() => {
    if (!accountId || quick) return;
    let stale = false;
    startFetch(async () => {
      const lines = await fetchCustomerReturnableLines(accountId, noteId);
      if (!stale) setPurchases({ accountId, lines });
    });
    return () => { stale = true; };
  }, [accountId, quick, noteId]);

  // Quick notes have no selected customer, so nothing limits them.
  const limited = !quick && Boolean(accountId);
  const loaded = limited && purchases.accountId === accountId;
  const docLines = loaded ? purchases.lines : [];
  const returnable = docLines.filter((l) => l.qty > 0);
  const visibleItems = limited ? [...new Set(returnable.map((l) => l.item_name))].map((name) => ({ name })) : items;
  const batchesFor = (name: string) => returnable.filter((l) => keyOf(l.item_name, "") === keyOf(name, ""));

  const totals = useMemo(() => {
    let total = 0, vat = 0, discount = 0;
    for (const line of rows) {
      const a = lineAmounts(line);
      total += a.amount; vat += a.vat; discount += a.discount;
    }
    total = round2(total); vat = round2(vat); discount = round2(discount);
    return { total, vat, discount, amount: round2(total + vat - discount) };
  }, [rows]);

  function updateRow(i: number, patch: Partial<LineDraft>) { setRows((cur) => cur.map((r, idx) => idx === i ? { ...r, ...patch } : r)); }
  function fromPurchase(doc: ReturnableLine): Partial<LineDraft> {
    return {
      itemName: doc.item_name,
      pack: doc.pack ?? "",
      batch: doc.batch ?? "",
      mrp: doc.mrp != null ? String(doc.mrp) : "",
      rate: doc.rate != null ? String(doc.rate) : (doc.mrp != null ? String(doc.mrp) : ""),
      discount: doc.discount != null ? String(doc.discount) : "0",
      vat: doc.vat != null ? String(doc.vat) : "0",
      expDate: doc.exp_date ? dateInput(new Date(doc.exp_date)) : "",
      qty: String(Math.min(1, doc.qty)),
      totalUnits: doc.total_units != null ? String(doc.total_units) : "",
    };
  }
  function pickItem(i: number, name: string) {
    setLinesTouched(true);
    const doc = batchesFor(name)[0];
    if (doc) {
      updateRow(i, { ...fromPurchase(doc), itemName: name });
    } else {
      const item = items.find((x) => x.name === name);
      updateRow(i, { itemName: name, batch: "", ...(item?.pack && !rows[i]?.pack ? { pack: item.pack } : {}) });
    }
  }
  function pickBatch(i: number, batch: string) {
    setLinesTouched(true);
    const doc = batchesFor(rows[i].itemName).find((l) => (l.batch ?? "") === batch);
    if (doc) updateRow(i, { ...fromPurchase(doc), itemName: rows[i].itemName });
  }
  function batchSelect(row: LineDraft, index: number, className: string) {
    const options = batchesFor(row.itemName);
    const current = row.batch.trim().toUpperCase();
    return (
      <Select value={current} onChange={(e) => pickBatch(index, e.currentTarget.value)} aria-label={`Batch for line ${index + 1}`} className={className} disabled={!limited}>
        {options.some((l) => (l.batch ?? "") === current) ? null : <option value={current}>{current || "—"}</option>}
        {options.map((l) => <option key={l.batch ?? ""} value={l.batch ?? ""}>{l.batch ?? "No batch"} ({l.qty} left)</option>)}
      </Select>
    );
  }
  function addRow() { setLinesTouched(true); setRows((c) => [...c, { ...empty }]); }
  function removeRow(i: number) { setLinesTouched(true); setRows((c) => c.length === 1 ? [{ ...empty }] : c.filter((_, idx) => idx !== i)); }

  // Several lines can name the same item + batch, so the limit applies to their sum.
  const requested = new Map<string, number>();
  for (const r of rows) requested.set(keyOf(r.itemName, r.batch), (requested.get(keyOf(r.itemName, r.batch)) ?? 0) + num(r.qty));

  const lineIssues = rows.map((r) => {
    const issues: string[] = [];
    if (!r.itemName.trim()) issues.push(`${labels.ITEM} is required.`);
    if (num(r.qty) <= 0) issues.push("Qty must be greater than 0.");
    if (num(r.rate || r.mrp) < 0) issues.push("Rate cannot be negative.");
    if (loaded && r.itemName.trim()) {
      const key = keyOf(r.itemName, r.batch);
      const doc = docLines.find((l) => keyOf(l.item_name, l.batch) === key);
      if (!doc) issues.push("This customer has not purchased this item and batch.");
      else if ((requested.get(key) ?? 0) > doc.qty) issues.push(doc.qty > 0 ? `Only ${doc.qty} can be returned (purchased ${doc.sold_qty}).` : "Already fully returned.");
    }
    return issues;
  });
  const hasLineErrors = lineIssues.some((i) => i.length > 0);

  const payload = useMemo(() => JSON.stringify(rows.map((l) => ({ itemName: l.itemName, pack: l.pack, qty: num(l.qty), totalUnits: l.totalUnits === "" ? null : num(l.totalUnits), batch: l.batch, mrp: num(l.mrp || l.rate), expDate: l.expDate || null, rate: num(l.rate || l.mrp), discount: num(l.discount), vat: num(l.vat) }))), [rows]);

  React.useEffect(() => {
    form.setFieldValue("lines", payload);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload]);

  return (
    <>
    <AppForm form={form} className="space-y-5">
      {note ? <input type="hidden" name="id" value={note.id} /> : null}
      <input type="hidden" name="lines" value={payload} />
      <input type="hidden" name="quick" value={quick ? "on" : ""} />
      <RequiredFieldsNote />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Note number" htmlFor="cn-number"><Input id="cn-number" value={String(nextNumber)} placeholder={String(nextNumber)} disabled /></Field>
        <Field label="Date" htmlFor="noteDate" error={fieldError(form, "noteDate")} required><Input {...bind(form, "noteDate")} type="date" /></Field>
      </div>

      <label className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]">
        <input type="checkbox" checked={quick} onChange={(e) => { const v = e.currentTarget.checked; setQuick(v); form.setFieldValue("quick", v ? "on" : ""); }} className="mt-0.5" />
        <span>Quick credit note - the customer is not in the account list. Their name, phone and address are kept with this note.</span>
      </label>

      {quick ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Customer name" htmlFor="client" error={fieldError(form, "client")} required><Input {...bind(form, "client")} /></Field>
          <Field label="Customer phone" htmlFor="clientPhone" error={fieldError(form, "clientPhone")} required><Input {...bind(form, "clientPhone")} /></Field>
          <Field label="Customer address" htmlFor="clientAddress" error={fieldError(form, "clientAddress")}><Input {...bind(form, "clientAddress")} /></Field>
        </div>
      ) : (
        <>
          <Field label="Customer" htmlFor="accountId" error={fieldError(form, "accountId")} required>
            <SearchableSelect {...bind(form, "accountId")} placeholder="Search customer..." options={localAccounts.map((a) => ({ value: a.id, label: a.name, detail: a.code }))} onAdd={(q) => { setAddAccountSearch(q); setAddAccountOpen(true); }} addLabel="Add customer" onSearch={async (q) => { const r = await searchAccounts("customer", q); return r.map((a) => ({ value: a.id, label: a.name, detail: a.code })); }} />
          </Field>
          <Field label="Client / reference name" htmlFor="client" error={fieldError(form, "client")}><Input {...bind(form, "client")} /></Field>
        </>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[var(--text)]">Returned items <span className="text-rose-600">*</span></p>
            {!isMobile && <p className="text-xs text-[var(--text-muted)]">Add the items being returned. Line amount = qty x rate + GST - discount%.{limited ? " Only items this customer purchased can be returned." : ""}</p>}
          </div>
          {!isMobile && <button type="button" onClick={addRow} className={buttonClasses("outline")}><Plus size={16} />Add line</button>}
        </div>

        <datalist id="cn-item-options">{visibleItems.map((item) => <option key={item.name} value={item.name} />)}</datalist>

        {isMobile ? (
        <div className="space-y-3">
          {rows.map((row, index) => {
            const amounts = lineAmounts(row);
            const issues = linesTouched ? lineIssues[index] ?? [] : [];
            return (
              <MobileLineCard key={index} index={index} amount={formatMoney(amounts.amount + amounts.vat - amounts.discount)} onRemove={() => removeRow(index)} issues={issues}>
                <MobileField label={labels.ITEM + " *"}>
                  <Input list="cn-item-options" value={row.itemName} onChange={(e) => pickItem(index, e.currentTarget.value)} onBlur={() => setLinesTouched(true)} placeholder={labels.ITEM} className="h-10 text-sm" />
                </MobileField>
                <MobileField label="Batch">{batchSelect(row, index, "h-10 text-sm")}</MobileField>
                <MobileRow>
                  <MobileField label="Qty *"><Input type="number" min="0" step="0.001" value={row.qty} onChange={(e) => updateRow(index, { qty: e.currentTarget.value })} onBlur={() => setLinesTouched(true)} className="h-10 text-sm text-right" /></MobileField>
                  <MobileField label="Rate / MRP"><Input type="number" min="0" step="0.01" value={row.rate} onChange={(e) => updateRow(index, { rate: e.currentTarget.value, mrp: e.currentTarget.value })} className="h-10 text-sm text-right" /></MobileField>
                </MobileRow>
                <MobileRow>
                  <MobileField label="Disc%"><Input type="number" min="0" step="0.0001" value={row.discount} onChange={(e) => updateRow(index, { discount: e.currentTarget.value })} className="h-10 text-sm text-right" /></MobileField>
                  <MobileField label="GST%"><Input type="number" min="0" step="0.0001" value={row.vat} onChange={(e) => updateRow(index, { vat: e.currentTarget.value })} className="h-10 text-sm text-right" /></MobileField>
                </MobileRow>
              </MobileLineCard>
            );
          })}
          <MobileAddLine onClick={addRow} />
        </div>
        ) : (
        <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)]">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <th className="px-2 py-2 font-semibold">#</th>
                <th className="px-2 py-2 font-semibold min-w-[180px]">{labels.ITEM} *</th>
                <th className="px-2 py-2 font-semibold w-[160px]">Batch</th>
                <th className="px-2 py-2 font-semibold text-right w-[120px]">Qty *</th>
                <th className="px-2 py-2 font-semibold text-right w-[140px]">Rate / MRP</th>
                <th className="px-2 py-2 font-semibold text-right w-[120px]">Disc%</th>
                <th className="px-2 py-2 font-semibold text-right w-[120px]">GST%</th>
                <th className="px-2 py-2 font-semibold text-right w-[100px]">Amount</th>
                <th className="px-2 py-2 w-[36px]"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {rows.map((row, index) => {
                const amounts = lineAmounts(row);
                const issues = linesTouched ? lineIssues[index] ?? [] : [];
                return (
                  <React.Fragment key={index}>
                    <tr className={issues.length > 0 ? "bg-rose-50/50" : ""}>
                      <td className="px-2 py-1.5 text-center text-[var(--text-muted)] font-medium">{index + 1}</td>
                      <td className="px-1 py-1">
                        <Input list="cn-item-options" value={row.itemName} onChange={(e) => pickItem(index, e.currentTarget.value)} onBlur={() => setLinesTouched(true)} placeholder={labels.ITEM} className="h-8 px-2 text-xs" />
                      </td>
                      <td className="px-1 py-1">{batchSelect(row, index, "h-8 w-full px-2 text-xs")}</td>
                      <td className="px-1 py-1">
                        <Input type="number" min="0" step="0.001" value={row.qty} onChange={(e) => updateRow(index, { qty: e.currentTarget.value })} onBlur={() => setLinesTouched(true)} className="h-8 w-full px-2 text-xs text-right" />
                      </td>
                      <td className="px-1 py-1">
                        <Input type="number" min="0" step="0.01" value={row.rate} onChange={(e) => updateRow(index, { rate: e.currentTarget.value, mrp: e.currentTarget.value })} className="h-8 w-full px-2 text-xs text-right" />
                      </td>
                      <td className="px-1 py-1">
                        <Input type="number" min="0" step="0.0001" value={row.discount} onChange={(e) => updateRow(index, { discount: e.currentTarget.value })} className="h-8 w-full px-2 text-xs text-right" />
                      </td>
                      <td className="px-1 py-1">
                        <Input type="number" min="0" step="0.0001" value={row.vat} onChange={(e) => updateRow(index, { vat: e.currentTarget.value })} className="h-8 w-full px-2 text-xs text-right" />
                      </td>
                      <td className="px-2 py-1.5 text-right font-medium text-[var(--text)]">{formatMoney(amounts.amount + amounts.vat - amounts.discount)}</td>
                      <td className="px-1 py-1 text-center">
                        <button type="button" onClick={() => removeRow(index)} className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600" aria-label={`Remove line ${index + 1}`}><Trash2 size={13} /></button>
                      </td>
                    </tr>
                    {issues.length > 0 ? (
                      <tr>
                        <td></td>
                        <td colSpan={8} className="px-2 pb-1.5">
                          <div className="flex flex-wrap gap-1.5">{issues.map((issue) => <span key={issue} className="inline-flex items-center rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700">{issue}</span>)}</div>
                        </td>
                      </tr>
                    ) : null}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
        {linesTouched && hasLineErrors ? <p className="text-xs font-medium text-rose-700">Fix the line item errors before saving.</p> : null}
      </div>

      <Field label="Memo" htmlFor="memo" error={fieldError(form, "memo")}><Textarea {...bind(form, "memo")} rows={2} /></Field>

      <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm">
        <div className="flex justify-between"><span className="text-[var(--text-muted)]">Subtotal</span><span>{formatMoney(totals.total)}</span></div>
        <div className="flex justify-between"><span className="text-[var(--text-muted)]">GST</span><span>{formatMoney(totals.vat)}</span></div>
        <div className="flex justify-between"><span className="text-[var(--text-muted)]">Discount</span><span>-{formatMoney(totals.discount)}</span></div>
        <div className="mt-2 flex justify-between border-t border-[var(--border)] pt-2 font-semibold text-[var(--text)]"><span>Credit note amount</span><span>{formatMoney(totals.amount)}</span></div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Amount refunded now" htmlFor="amountPaid"><Input name="amountPaid" type="number" step="0.01" min="0" max={totals.amount} defaultValue="" placeholder="0" /></Field>
        <Field label="Payment method" htmlFor="payMethod" error={fieldError(form, "payMethod")}>
          <Select {...bind(form, "payMethod")}>
            {tenderMethods.map((value) => <option key={value} value={value}>{paymentMethodLabel[value]}</option>)}
          </Select>
        </Field>
        <Field label="Receipt no." htmlFor="receiptNo"><Input name="receiptNo" placeholder="If money refunded" /></Field>
      </div>
      <p className="text-xs text-[var(--text-muted)]">Any amount not refunded now will be automatically credited to the customer&apos;s retainer balance.</p>

      {state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <div className="flex items-center gap-2">
        <Button type="submit" disabled={form.isSubmitting || !form.isValid || hasLineErrors}><Save size={16} /> {form.isSubmitting ? "Saving..." : note ? "Update credit note" : "Save credit note"}</Button>
        <Link href="/credit-notes" className={buttonClasses("secondary")}><X size={16} />Cancel</Link>
      </div>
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
