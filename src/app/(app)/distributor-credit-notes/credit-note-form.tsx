"use client";

import React from "react";
import Link from "next/link";
import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { Plus, Save, Trash2, X } from "lucide-react";
import { useIsMobile, MobileLineCard, MobileRow, MobileField, MobileValue, MobileAddLine } from "@/components/ui/mobile-line-editor";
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
import { fetchDistributorBillLines, saveDistributorCreditNoteAction, type FormState } from "./actions";
import type { AccountDocLine } from "@/lib/procedures";

export type LineDraft = { itemName: string; pack: string; qty: string; totalUnits: string; batch: string; mrp: string; expDate: string; rate: string; discount: string; vat: string; free: string };
const empty: LineDraft = { itemName: "", pack: "", qty: "1", totalUnits: "", batch: "", mrp: "", expDate: "", rate: "", discount: "0", vat: "0", free: "0" };
const num = (v: string) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const round2 = (v: number) => Math.round(v * 100) / 100;
const PACK_RE = /^\d+\*\d+$/;

function lineAmounts(line: LineDraft) {
  const amount = round2(num(line.qty) * num(line.rate || line.mrp));
  const vat = round2((amount * num(line.vat)) / 100);
  const discount = round2(((amount + vat) * num(line.discount)) / 100);
  return { amount, vat, discount };
}

type NoteDefaults = { id: string; accountId: string; noteNumber: string; noteDate: string; memo: string | null } | null;

const schema = yup.object({
  id: yup.string(),
  accountId: yup.string().trim().required("Choose a distributor"),
  noteNumber: yup.string().trim().required("Note number is required").max(40, "Note number is too long"),
  noteDate: yup.string().required("Date is required"),
  memo: yup.string().max(500, "Memo is too long"),
  payMethod: yup.string(),
  lines: yup.string(),
});

type Values = yup.InferType<typeof schema>;

export function DistributorCreditNoteForm({ note, lines, accounts, items, restrictions }: { note: NoteDefaults; lines: LineDraft[]; accounts: { id: string; name: string; code: string }[]; items: { name: string; pack: string | null }[]; restrictions: Record<string, string[]> }) {
  const labels = useLabels();
  const isMobile = useIsMobile();
  const [state, formAction] = useActionState<FormState, FormData>(saveDistributorCreditNoteAction, { status: "idle" });
  const [rows, setRows] = useState<LineDraft[]>(lines.length > 0 ? lines : [{ ...empty }]);
  const [linesTouched, setLinesTouched] = useState(false);
  const [localAccounts, setLocalAccounts] = useState(accounts);
  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [addAccountSearch, setAddAccountSearch] = useState("");
  const [docLines, setDocLines] = useState<AccountDocLine[]>([]);
  const [, startFetch] = useTransition();

  const form = useServerForm<Values>({
    initialValues: {
      id: note?.id ?? "",
      accountId: note?.accountId ?? "",
      noteNumber: note?.noteNumber ?? "",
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

  useEffect(() => {
    if (!accountId) { setDocLines([]); return; }
    startFetch(async () => {
      const lines = await fetchDistributorBillLines(accountId);
      setDocLines(lines);
    });
  }, [accountId]);

  const docItemNames = useMemo(() => [...new Set(docLines.map((l) => l.item_name).filter(Boolean))], [docLines]);
  const visibleItems = docItemNames.length > 0 ? items.filter((i) => docItemNames.includes(i.name)) : items;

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
  function pickItem(i: number, name: string) {
    setLinesTouched(true);
    const doc = docLines.find((l) => l.item_name === name);
    if (doc) {
      updateRow(i, {
        itemName: name,
        pack: doc.pack ?? "",
        batch: doc.batch ?? "",
        mrp: doc.mrp != null ? String(doc.mrp) : "",
        rate: doc.rate != null ? String(doc.rate) : (doc.mrp != null ? String(doc.mrp) : ""),
        discount: doc.discount != null ? String(doc.discount) : "0",
        vat: doc.vat != null ? String(doc.vat) : "0",
        expDate: doc.exp_date ? dateInput(new Date(doc.exp_date)) : "",
        qty: "1",
        totalUnits: doc.total_units != null ? String(doc.total_units) : "",
        free: doc.free != null ? String(doc.free) : "0",
      });
    } else {
      const item = items.find((x) => x.name === name);
      updateRow(i, { itemName: name, ...(item?.pack && !rows[i]?.pack ? { pack: item.pack } : {}) });
    }
  }
  function addRow() { setLinesTouched(true); setRows((c) => [...c, { ...empty }]); }
  function removeRow(i: number) { setLinesTouched(true); setRows((c) => c.length === 1 ? [{ ...empty }] : c.filter((_, idx) => idx !== i)); }

  const lineIssues = rows.map((l) => {
    const issues: string[] = [];
    if (!l.itemName.trim()) issues.push(`${labels.ITEM} is required.`);
    if (num(l.qty) <= 0) issues.push("Qty must be greater than 0.");
    if (l.pack && !PACK_RE.test(l.pack.trim())) issues.push("Pack must be like 10*10.");
    if (num(l.rate || l.mrp) < 0) issues.push("Rate cannot be negative.");
    return issues;
  });
  const hasLineErrors = lineIssues.some((i) => i.length > 0);
  const payload = useMemo(() => JSON.stringify(rows.map((l) => ({ itemName: l.itemName, pack: l.pack, qty: num(l.qty), totalUnits: l.totalUnits === "" ? null : num(l.totalUnits), batch: l.batch, mrp: num(l.mrp), expDate: l.expDate || null, rate: num(l.rate || l.mrp), discount: num(l.discount), vat: num(l.vat), free: num(l.free) }))), [rows]);

  React.useEffect(() => {
    form.setFieldValue("lines", payload);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload]);

  return (
    <>
    <AppForm form={form} className="space-y-5">
      {note ? <input type="hidden" name="id" value={note.id} /> : null}
      <input type="hidden" name="lines" value={payload} />
      <RequiredFieldsNote />

      <div className="grid gap-4 sm:grid-cols-2" data-guide="dcn-form-details">
        <Field label="Distributor note number" htmlFor="noteNumber" error={fieldError(form, "noteNumber")} required>
          <Input {...bind(form, "noteNumber")} />
        </Field>
        <Field label="Date" htmlFor="noteDate" error={fieldError(form, "noteDate")} required>
          <Input {...bind(form, "noteDate")} type="date" />
        </Field>
      </div>

      <Field label="Distributor" htmlFor="accountId" error={fieldError(form, "accountId")} required>
        <SearchableSelect {...bind(form, "accountId")} placeholder="Search distributor..." options={localAccounts.map((a) => ({ value: a.id, label: a.name, detail: a.code }))} onAdd={(q) => { setAddAccountSearch(q); setAddAccountOpen(true); }} addLabel="Add distributor" onSearch={async (q) => { const r = await searchAccounts("distributor", q); return r.map((a) => ({ value: a.id, label: a.name, detail: a.code })); }} />
      </Field>

      <div className="space-y-3" data-guide="dcn-lines-totals">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[var(--text)]">Returned items <span className="text-rose-600">*</span></p>
            {!isMobile && <p className="text-xs text-[var(--text-muted)]">Add the items being returned. Line amount = qty x rate + GST - discount%.</p>}
          </div>
          {!isMobile && <button type="button" onClick={addRow} className={buttonClasses("outline")}><Plus size={16} />Add line</button>}
        </div>

        <datalist id="dcn-item-options">{visibleItems.map((item) => <option key={item.name} value={item.name} />)}</datalist>

        {isMobile ? (
        <div className="space-y-3">
          {rows.map((row, index) => {
            const amounts = lineAmounts(row);
            const issues = linesTouched ? lineIssues[index] ?? [] : [];
            return (
              <MobileLineCard key={index} index={index} amount={formatMoney(amounts.amount + amounts.vat - amounts.discount)} onRemove={() => removeRow(index)} issues={issues}>
                <MobileField label={labels.ITEM + " *"}>
                  <Input list="dcn-item-options" value={row.itemName} onChange={(e) => pickItem(index, e.currentTarget.value)} onBlur={() => setLinesTouched(true)} placeholder={labels.ITEM} className="h-10 text-sm" />
                </MobileField>
                <MobileRow>
                  <MobileField label={labels.CODE}><Input value={row.batch} onChange={(e) => updateRow(index, { batch: e.currentTarget.value.toUpperCase() })} placeholder={labels.CODE} className="h-10 text-sm" /></MobileField>
                  <MobileField label="Pack"><Input value={row.pack} onChange={(e) => updateRow(index, { pack: e.currentTarget.value })} placeholder="10*10" className="h-10 text-sm" /></MobileField>
                </MobileRow>
                <MobileRow>
                  <MobileField label="Qty *"><Input type="number" min="0" step="0.001" value={row.qty} onChange={(e) => updateRow(index, { qty: e.currentTarget.value })} onBlur={() => setLinesTouched(true)} className="h-10 text-sm text-right" /></MobileField>
                  <MobileField label="Rate"><Input type="number" min="0" step="0.01" value={row.rate} onChange={(e) => updateRow(index, { rate: e.currentTarget.value })} onBlur={() => setLinesTouched(true)} className="h-10 text-sm text-right" /></MobileField>
                </MobileRow>
                <MobileRow>
                  <MobileField label="Disc%"><Input type="number" min="0" step="0.0001" value={row.discount} onChange={(e) => updateRow(index, { discount: e.currentTarget.value })} className="h-10 text-sm text-right" /></MobileField>
                  <MobileField label="GST%"><Input type="number" min="0" step="0.0001" value={row.vat} onChange={(e) => updateRow(index, { vat: e.currentTarget.value })} className="h-10 text-sm text-right" /></MobileField>
                </MobileRow>
                <MobileField label="Expiry"><Input type="date" value={row.expDate} onChange={(e) => updateRow(index, { expDate: e.currentTarget.value })} className="h-10 text-sm" /></MobileField>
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
                <th className="px-2 py-2 font-semibold min-w-[160px]">{labels.ITEM} *</th>
                <th className="px-2 py-2 font-semibold w-[100px]">{labels.CODE}</th>
                <th className="px-2 py-2 font-semibold text-right w-[100px]">Qty *</th>
                <th className="px-2 py-2 font-semibold text-right w-[90px]">Pack</th>
                <th className="px-2 py-2 font-semibold w-[110px]">Expiry</th>
                <th className="px-2 py-2 font-semibold text-right w-[110px]">Rate</th>
                <th className="px-2 py-2 font-semibold text-right w-[90px]">Disc%</th>
                <th className="px-2 py-2 font-semibold text-right w-[90px]">GST%</th>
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
                        <Input list="dcn-item-options" value={row.itemName} onChange={(e) => pickItem(index, e.currentTarget.value)} onBlur={() => setLinesTouched(true)} placeholder={labels.ITEM} className="h-8 px-2 text-xs" />
                      </td>
                      <td className="px-1 py-1"><Input value={row.batch} onChange={(e) => updateRow(index, { batch: e.currentTarget.value.toUpperCase() })} placeholder={labels.CODE} className="h-8 px-2 text-xs" /></td>
                      <td className="px-1 py-1"><Input type="number" min="0" step="0.001" value={row.qty} onChange={(e) => updateRow(index, { qty: e.currentTarget.value })} onBlur={() => setLinesTouched(true)} className="h-8 w-full px-2 text-xs text-right" /></td>
                      <td className="px-1 py-1"><Input value={row.pack} onChange={(e) => updateRow(index, { pack: e.currentTarget.value })} onBlur={() => setLinesTouched(true)} placeholder="10*10" className="h-8 px-2 text-xs" /></td>
                      <td className="px-1 py-1"><Input type="date" value={row.expDate} onChange={(e) => updateRow(index, { expDate: e.currentTarget.value })} className="h-8 px-2 text-xs" /></td>
                      <td className="px-1 py-1"><Input type="number" min="0" step="0.01" value={row.rate} onChange={(e) => updateRow(index, { rate: e.currentTarget.value })} onBlur={() => setLinesTouched(true)} className="h-8 w-full px-2 text-xs text-right" /></td>
                      <td className="px-1 py-1"><Input type="number" min="0" step="0.0001" value={row.discount} onChange={(e) => updateRow(index, { discount: e.currentTarget.value })} className="h-8 w-full px-2 text-xs text-right" /></td>
                      <td className="px-1 py-1"><Input type="number" min="0" step="0.0001" value={row.vat} onChange={(e) => updateRow(index, { vat: e.currentTarget.value })} className="h-8 w-full px-2 text-xs text-right" /></td>
                      <td className="px-2 py-1.5 text-right font-medium text-[var(--text)]">{formatMoney(amounts.amount + amounts.vat - amounts.discount)}</td>
                      <td className="px-1 py-1 text-center">
                        <button type="button" onClick={() => removeRow(index)} className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600" aria-label={`Remove line ${index + 1}`}><Trash2 size={13} /></button>
                      </td>
                    </tr>
                    {issues.length > 0 ? (
                      <tr>
                        <td></td>
                        <td colSpan={10} className="px-2 pb-1.5">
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
        <Field label="Amount received now" htmlFor="amountPaid"><Input name="amountPaid" type="number" step="0.01" min="0" max={totals.amount} defaultValue="" placeholder="0" /></Field>
        <Field label="Payment method" htmlFor="payMethod" error={fieldError(form, "payMethod")}>
          <Select {...bind(form, "payMethod")}>
            {tenderMethods.map((value) => <option key={value} value={value}>{paymentMethodLabel[value]}</option>)}
          </Select>
        </Field>
        <Field label="Receipt no." htmlFor="receiptNo"><Input name="receiptNo" placeholder="If money received" /></Field>
      </div>
      <p className="text-xs text-[var(--text-muted)]">Any amount not received now will be automatically credited to the distributor&apos;s credit balance.</p>

      {state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <div className="flex items-center gap-2">
        <Button type="submit" disabled={form.isSubmitting || !form.isValid || hasLineErrors}><Save size={16} /> {form.isSubmitting ? "Saving..." : note ? "Update credit note" : "Save credit note"}</Button>
        <Link href="/distributor-credit-notes" className={buttonClasses("secondary")}><X size={16} />Cancel</Link>
      </div>
    </AppForm>

    <QuickAddModal
      open={addAccountOpen}
      onClose={() => setAddAccountOpen(false)}
      title="Quick add distributor"
      fields={[
        { name: "name", label: "Name", required: true, placeholder: "Distributor name", defaultValue: addAccountSearch },
        { name: "phone", label: "Phone", placeholder: "Mobile number" },
      ]}
      onSave={async (vals) => {
        const res = await quickAddAccount({ type: "DISTRIBUTOR", name: vals.name, phone: vals.phone });
        if (!res.ok) return res.message;
        setLocalAccounts((prev) => [...prev, { id: res.id, name: res.name, code: res.code ?? "" }]);
        form.handleChange({ target: { name: "accountId", value: res.id } });
        return null;
      }}
    />
    </>
  );
}
