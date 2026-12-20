"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { Plus, Save, Trash2, X } from "lucide-react";
import * as yup from "yup";

import { Button, buttonClasses } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote, Select, Textarea } from "@/components/ui/form-controls";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { formatMoney } from "@/lib/utils";
import { saveDistributorCreditNoteAction, type FormState } from "./actions";

export type LineDraft = { itemName: string; pack: string; qty: string; totalUnits: string; batch: string; mrp: string; expDate: string; rate: string; discount: string; vat: string; free: string };
const empty: LineDraft = { itemName: "", pack: "", qty: "1", totalUnits: "", batch: "", mrp: "", expDate: "", rate: "", discount: "0", vat: "0", free: "0" };
const num = (v: string) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const round2 = (v: number) => Math.round(v * 100) / 100;
const PACK_RE = /^\d+\*\d+$/;

type NoteDefaults = { id: string; accountId: string; noteNumber: string; noteDate: string; memo: string | null } | null;

const schema = yup.object({
  id: yup.string(),
  accountId: yup.string().trim().required("Choose a distributor"),
  noteNumber: yup.string().trim().required("Note number is required").max(40, "Note number is too long"),
  noteDate: yup.string().required("Date is required"),
  memo: yup.string().max(500, "Memo is too long"),
  lines: yup.string(),
});

type Values = yup.InferType<typeof schema>;

export function DistributorCreditNoteForm({ note, lines, accounts, items, restrictions }: { note: NoteDefaults; lines: LineDraft[]; accounts: { id: string; name: string; code: string }[]; items: { name: string; pack: string | null }[]; restrictions: Record<string, string[]> }) {
  const [state, formAction] = useActionState<FormState, FormData>(saveDistributorCreditNoteAction, { status: "idle" });
  const [rows, setRows] = useState<LineDraft[]>(lines.length > 0 ? lines : [{ ...empty }]);
  const [linesTouched, setLinesTouched] = useState(false);

  const form = useServerForm<Values>({
    initialValues: {
      id: note?.id ?? "",
      accountId: note?.accountId ?? "",
      noteNumber: note?.noteNumber ?? "",
      noteDate: note?.noteDate ?? new Date().toISOString().slice(0, 10),
      memo: note?.memo ?? "",
      lines: "[]",
    },
    validationSchema: schema,
    action: formAction,
    state,
  });

  const accountId = form.values.accountId;
  const allowed = accountId ? restrictions[accountId] : undefined;
  const visibleItems = allowed && allowed.length > 0 ? items.filter((i) => allowed.includes(i.name)) : items;
  const totals = useMemo(() => { let total = 0, vat = 0, discount = 0; for (const l of rows) { const amount = round2(num(l.qty) * num(l.rate || l.mrp)); const v = round2(amount * num(l.vat) / 100); const d = round2((amount + v) * num(l.discount) / 100); total += amount; vat += v; discount += d; } total = round2(total); vat = round2(vat); discount = round2(discount); return { total, vat, discount, amount: round2(total + vat - discount) }; }, [rows]);

  function updateRow(i: number, patch: Partial<LineDraft>) { setRows((cur) => cur.map((r, idx) => idx === i ? { ...r, ...patch } : r)); }
  function pickItem(i: number, name: string) { const item = items.find(x => x.name === name); updateRow(i, { itemName: name, ...(item?.pack && !rows[i]?.pack ? { pack: item.pack } : {}) }); }
  function addRow() { setRows((c) => [...c, { ...empty }]); }
  function removeRow(i: number) { setRows((c) => c.length === 1 ? [{ ...empty }] : c.filter((_, idx) => idx !== i)); setLinesTouched(true); }

  const lineIssues = rows.map((l) => {
    const issues: string[] = [];
    if (!l.itemName.trim()) issues.push("Item is required.");
    if (num(l.qty) <= 0) issues.push("Qty must be greater than 0.");
    if (l.pack && !PACK_RE.test(l.pack.trim())) issues.push("Pack must be like 10*10 (numbers and * only).");
    if (num(l.rate || l.mrp) < 0) issues.push("Rate cannot be negative.");
    return issues;
  });
  const hasLineErrors = lineIssues.some((i) => i.length > 0);
  const payload = JSON.stringify(rows.map((l) => ({ itemName: l.itemName, pack: l.pack, qty: num(l.qty), totalUnits: l.totalUnits === "" ? null : num(l.totalUnits), batch: l.batch, mrp: num(l.mrp), expDate: l.expDate || null, rate: num(l.rate || l.mrp), discount: num(l.discount), vat: num(l.vat), free: num(l.free) })));

  return (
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
        <Select {...bind(form, "accountId")}><option value="">Choose a distributor...</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.code})</option>)}</Select>
      </Field>
      <div className="space-y-3" data-guide="dcn-lines-totals">
        <div className="flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Returned items <span className="text-rose-600">*</span></p><button type="button" onClick={addRow} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-teal)] hover:text-[var(--color-teal)]"><Plus size={14} />Add line</button></div>
        {rows.map((row, index) => {
          const issues = lineIssues[index] ?? [];
          const showIssues = linesTouched;
          return (
          <div key={index} className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3">
            <div className="mb-2 flex items-center justify-between"><p className="text-xs font-semibold text-[var(--text-muted)]">Line {index + 1}</p><button type="button" onClick={() => removeRow(index)} className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600" aria-label="Remove line"><Trash2 size={14} /></button></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2"><label className="mb-1.5 block text-xs font-medium text-[var(--text)]">Item <span className="text-rose-600">*</span></label><Input value={row.itemName} onChange={(e) => pickItem(index, e.currentTarget.value)} onBlur={() => setLinesTouched(true)} list="dcn-item-options" placeholder="Item name" /></div>
              <div><label className="mb-1.5 block text-xs font-medium text-[var(--text)]">Pack</label><Input value={row.pack} onChange={(e) => updateRow(index, { pack: e.currentTarget.value })} onBlur={() => setLinesTouched(true)} placeholder="e.g. 10*10" /></div>
              <div><label className="mb-1.5 block text-xs font-medium text-[var(--text)]">Qty <span className="text-rose-600">*</span></label><Input type="number" min="0" step="0.001" value={row.qty} onChange={(e) => updateRow(index, { qty: e.currentTarget.value })} onBlur={() => setLinesTouched(true)} /></div>
              <div><label className="mb-1.5 block text-xs font-medium text-[var(--text)]">Rate</label><Input type="number" min="0" step="0.01" value={row.rate} onChange={(e) => updateRow(index, { rate: e.currentTarget.value })} onBlur={() => setLinesTouched(true)} /></div>
              <div><label className="mb-1.5 block text-xs font-medium text-[var(--text)]">Discount %</label><Input type="number" min="0" step="0.0001" value={row.discount} onChange={(e) => updateRow(index, { discount: e.currentTarget.value })} /></div>
              <div><label className="mb-1.5 block text-xs font-medium text-[var(--text)]">GST %</label><Input type="number" min="0" step="0.0001" value={row.vat} onChange={(e) => updateRow(index, { vat: e.currentTarget.value })} /></div>
              <div className="sm:col-span-2 text-right text-xs text-[var(--text-muted)]">Line amount: <span className="font-semibold text-[var(--text)]">{formatMoney(round2(num(row.qty) * num(row.rate || row.mrp) * (1 + num(row.vat) / 100) * (1 - num(row.discount) / 100)))}</span></div>
              {showIssues && issues.length > 0 ? <div className="sm:col-span-2">{issues.map((msg) => <p key={msg} className="text-xs font-medium text-rose-700">{msg}</p>)}</div> : null}
            </div>
          </div>
        );})}
        <datalist id="dcn-item-options">{visibleItems.map((item) => <option key={item.name} value={item.name} />)}</datalist>
        {linesTouched && hasLineErrors ? <p className="text-xs text-[var(--text-muted)]">Fix the line errors above to save.</p> : null}
      </div>
      <Field label="Memo" htmlFor="memo" error={fieldError(form, "memo")}><Textarea {...bind(form, "memo")} rows={2} /></Field>
      <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm"><div className="flex justify-between"><span className="text-[var(--text-muted)]">Subtotal</span><span>{formatMoney(totals.total)}</span></div><div className="flex justify-between"><span className="text-[var(--text-muted)]">GST</span><span>{formatMoney(totals.vat)}</span></div><div className="flex justify-between"><span className="text-[var(--text-muted)]">Discount</span><span>-{formatMoney(totals.discount)}</span></div><div className="mt-2 flex justify-between border-t border-[var(--border)] pt-2 font-semibold text-[var(--text)]"><span>Credit note amount</span><span>{formatMoney(totals.amount)}</span></div></div>
      {state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <div className="flex items-center gap-2"><Button type="submit" disabled={form.isSubmitting || !form.isValid || hasLineErrors}><Save size={16} /> {form.isSubmitting ? "Saving..." : note ? "Update credit note" : "Save credit note"}</Button><Link href="/distributor-credit-notes" className={buttonClasses("secondary")}><X size={16} />Cancel</Link></div>
    </AppForm>
  );
}
