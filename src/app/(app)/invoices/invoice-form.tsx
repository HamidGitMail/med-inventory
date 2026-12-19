"use client";

import React from"react";
import Link from"next/link";
import { useActionState, useMemo, useState } from"react";
import { Plus, Save, Trash2, X } from"lucide-react";
import * as yup from "yup";

import { Button, buttonClasses } from"@/components/ui/button";
import { Field, Input, RequiredFieldsNote, Select, Textarea } from "@/components/ui/form-controls";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { formatMoney } from"@/lib/utils";

import { lookupItemDefaults } from"../items/actions";

import { saveInvoice, type FormState } from"./actions";

type DefaultField ="rate" |"mrp" |"discount" |"vat";

function applyDefaultFields(
 row: LineDraft,
 values: Partial<Record<DefaultField, number>>
): LineDraft {
 const autoFilled = new Set(row.autoFilled ?? []);
 const next: LineDraft = { ...row };
 const filled = new Set<DefaultField>();
 (Object.keys(values) as DefaultField[]).forEach((field) => {
 const current = row[field];
 const blank = current ==="" || Number(current) === 0;
 if (!blank && !autoFilled.has(field)) return;
 const value = values[field] ?? 0;
 if (value > 0) {
 next[field] = String(value);
 filled.add(field);
 } else if (autoFilled.has(field)) {
 next[field] ="";
 }
 });
 next.autoFilled = [...filled];
 return next;
}

type InvoiceDefaults = {
 id: string;
 accountId: string;
 invoiceType: number;
 invoiceDate: string;
 memo: string | null;
 client: string | null;
 amount?: number;
 markup?: number;
 discountPct?: number;
} | null;

export type LineDraft = {
 itemName: string;
 pack: string;
 qty: string;
 totalUnits: string;
 batch: string;
 mrp: string;
 expDate: string;
 rate: string;
 discount: string;
 vat: string;
 free: string;
 hsnCode: string;
 autoFilled?: DefaultField[];
};

export type StockBatch = { batch: string; qty: number; expDate: string; reorderLevel?: number };

function todayIso() {
 const now = new Date();
 const pad = (value: number) => String(value).padStart(2,"0");
 return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function isExpired(expDate: string) {
 return expDate !=="" && expDate < todayIso();
}

function defaultBatch(list: StockBatch[]) {
 const earliest = [...list].sort((a, b) =>
 (a.expDate ||"9999-12-31").localeCompare(b.expDate ||"9999-12-31")
 );
 return (earliest.find((stock) => !isExpired(stock.expDate)) ?? earliest[0])?.batch ??"";
}

const emptyLine: LineDraft = {
 itemName:"",
 pack:"",
 qty:"1",
 totalUnits:"",
 batch:"",
 mrp:"",
 expDate:"",
 rate:"",
 discount:"0",
 vat:"0",
 free:"",
 hsnCode:"",
};

const round2 = (value: number) => Math.round(value * 100) / 100;
const num = (value: string) => {
 const parsed = Number(value);
 return Number.isFinite(parsed) ? parsed : 0;
};
const PACK_RE = /^\d+\*\d+$/;

const schema = yup.object({
  id: yup.string(),
  accountId: yup.string().when("invoiceType", { is: (v: string) => v !== "2", then: (s) => s.trim().required("Choose a customer"), otherwise: (s) => s }),
  client: yup.string().when("invoiceType", { is: "2", then: (s) => s.trim().required("Quick customer name is required"), otherwise: (s) => s.max(120) }),
  clientPhone: yup.string().max(30),
  clientAddress: yup.string().max(300),
  clientEmail: yup.string().email("Enter a valid email"),
  invoiceNumber: yup.string(),
  invoiceType: yup.string().required(),
  invoiceDate: yup.string().required("Date is required"),
  amount: yup.string().when("invoiceType", { is: "3", then: (s) => s.required("Amount is required").test("gt", "Amount must be greater than 0", (v) => Number(v) > 0), otherwise: (s) => s }),
  markup: yup.string().test("num", "Markup cannot be negative", (v) => !v || Number(v) >= 0),
  discountPct: yup.string().test("num", "Discount must be 0-100", (v) => !v || (Number(v) >= 0 && Number(v) <= 100)),
  amountPaid: yup.string().test("num", "Amount paid cannot be negative", (v) => !v || Number(v) >= 0),
  memo: yup.string().max(500, "Memo is too long"),
  lines: yup.string(),
});

function lineAmounts(line: LineDraft) {
 const amount = round2(num(line.qty) * num(line.rate));
 const vat = round2((amount * num(line.vat)) / 100);
 const discount = round2(((amount + vat) * num(line.discount)) / 100);
 return { amount, vat, discount };
}
function packFactor(pack: string) { const match = /^\s*(\d+(?:\.\d+)?)\s*[*xX]\s*(\d+(?:\.\d+)?)\s*$/.exec(pack); return match ? Number(match[1]) * Number(match[2]) : null; }

export function InvoiceForm({
 invoice,
 lines,
 accounts,
 items,
 batches,
 restrictions,
 quickPhone,
 quickAddress,
 quickEmail,
 allowExpiredSale = true,
 expiryAlertDays = 30,
 shopStateCode,
 accountStateCodes,
}: {
 invoice: InvoiceDefaults;
 lines: LineDraft[];
 accounts: { id: string; name: string; code: string }[];
 items: { name: string; pack: string | null; barcode?: string | null; reorderLevel?: number }[];
 batches: Record<string, StockBatch[]>;
 restrictions: Record<string, string[]>;
 quickPhone: string;
 quickAddress: string;
 quickEmail: string;
 allowExpiredSale?: boolean;
 expiryAlertDays?: number;
 shopStateCode?: string;
 accountStateCodes?: Record<string, string>;
}) {
 const [state, formAction] = useActionState<FormState, FormData>(saveInvoice, { status: "idle" });
 const [rows, setRows] = useState<LineDraft[]>(lines.length > 0 ? lines : [{ ...emptyLine }]);
 const [linesTouched, setLinesTouched] = useState(false);
 const [submitAttempted, setSubmitAttempted] = useState(false);

 const form = useServerForm<Record<string, string>>({
   initialValues: {
     id: invoice?.id ?? "",
     accountId: invoice?.accountId ?? "",
     client: invoice?.client ?? "",
     clientPhone: quickPhone ?? "",
     clientAddress: quickAddress ?? "",
     clientEmail: quickEmail ?? "",
     invoiceType: String(invoice?.invoiceType ?? 1),
     invoiceDate: invoice?.invoiceDate ?? new Date().toISOString().slice(0, 10),
     amount: invoice?.amount ? String(invoice.amount) : "",
     markup: invoice?.markup ? String(Math.round(invoice.markup * 100) / 100) : "0",
     discountPct: invoice?.discountPct ? String(Math.round(invoice.discountPct * 100) / 100) : "0",
     amountPaid: "0",
     memo: invoice?.memo ?? "",
     lines: "[]",
   },
   validationSchema: schema,
   action: formAction,
   state,
 });

 const amountPaid = String(form.values.amountPaid ?? "0");
 const type = String(form.values.invoiceType ?? "1");
 const accountId = String(form.values.accountId ?? "");
 const manualAmount = String(form.values.amount ?? "");
 const manualMarkup = String(form.values.markup ?? "0");
 const manualDiscount = String(form.values.discountPct ?? "0");
 const isQuick = type === "2";
 const isManual = type === "3";
 const showLineEditor = !isManual;
 const showLineErrors = linesTouched || submitAttempted || state.status === "error";
 const allowedItems = accountId ? restrictions[accountId] : undefined;
 const visibleItems = allowedItems && allowedItems.length > 0 ? items.filter((item) => allowedItems.includes(item.name)) : items;

 const totals = useMemo(() => {
 if (isManual) {
 const total = round2(Math.max(num(manualAmount), 0));
 const vat = round2((total * Math.max(num(manualMarkup), 0)) / 100);
 const discount = round2(
 ((total + vat) * Math.min(Math.max(num(manualDiscount), 0), 100)) / 100
 );
 const invoiceAmount = round2(total + vat - discount);
 const balance = round2(invoiceAmount - num(amountPaid));
 return { total, vat, discount, invoiceAmount, balance };
 }
 let total = 0;
 let vat = 0;
 let discount = 0;
 for (const line of rows) {
 const amounts = lineAmounts(line);
 total += amounts.amount;
 vat += amounts.vat;
 discount += amounts.discount;
 }
 total = round2(total);
 vat = round2(vat);
 discount = round2(discount);
 const invoiceAmount = round2(total + vat - discount);
 const balance = round2(invoiceAmount - num(amountPaid));
 return { total, vat, discount, invoiceAmount, balance };
 }, [rows, amountPaid, isManual, manualAmount, manualMarkup, manualDiscount]);

 function updateRow(index: number, patch: Partial<LineDraft>) {
 setRows((current) =>
 current.map((row, rowIndex) => {
 if (rowIndex !== index) return row;
 const next = {
 ...row,
 ...patch,
 autoFilled: (row.autoFilled ?? []).filter((field) => !(field in patch)),
 };
 const factor = packFactor(next.pack);
 if (!factor) return next;
 if ("qty" in patch || "pack" in patch) {
 return { ...next, totalUnits: String(Math.trunc(num(next.qty) * factor)) };
 }
 return next;
 })
 );
 }

 function applyDefaults(index: number, name: string, batch: string) {
 lookupItemDefaults(name, batch)
 .then((defaults) => {
 if (!defaults) return;
 setRows((current) =>
 current.map((row, rowIndex) => {
 if (rowIndex !== index || row.itemName !== name) return row;
 const mrpNum = defaults.defaultMrp > 0 ? defaults.defaultMrp : (defaults.defaultRate > 0 ? defaults.defaultRate : 0);
 const rateNum = mrpNum > 0 ? mrpNum : (defaults.defaultRate > 0 ? defaults.defaultRate : 0);
 const discountNum = defaults.invoiceDiscount > 0 ? defaults.invoiceDiscount : 0;
 const vatNum = defaults.invoiceMarkup > 0 ? defaults.invoiceMarkup : 0;
 return { ...row, mrp: String(mrpNum), rate: String(rateNum), discount: String(discountNum), vat: String(vatNum) };
 })
 );
 })
 .catch(() => undefined);
 }

 function addRow() {
 setRows((current) => [...current, { ...emptyLine }]);
 }

 function removeRow(index: number) {
 setRows((current) =>
 current.length === 1
 ? [{ ...emptyLine }]
 : current.filter((_, rowIndex) => rowIndex !== index)
 );
 }

 function pickItem(index: number, rawName: string) {
 const byBarcode = rawName ? items.find((i) => i.barcode && i.barcode === rawName) : undefined;
 const name = byBarcode ? byBarcode.name : rawName;
 const item = byBarcode ?? items.find((candidate) => candidate.name === name);
 const batch = defaultBatch(batches[name] ?? []);
 const pack = item?.pack ?? "";
 const factor = packFactor(pack);
 const qty = rows[index]?.qty ?? "1";
 updateRow(index, {
 itemName: name,
 batch,
 pack,
 totalUnits: factor ? String(Math.trunc(num(qty) * factor)) : "",
 mrp: "",
 rate: "",
 discount: "",
 vat: "",
 });
 if (name) applyDefaults(index, name, batch);
 }

 function pickBatch(index: number, name: string, batch: string) {
 updateRow(index, { batch, mrp: "", rate: "", discount: "", vat: "" });
 applyDefaults(index, name, batch);
 }

 function batchChoices(line: LineDraft) {
 const choices = (batches[line.itemName] ?? []).map((stock) => ({
 value: stock.batch,
 label: `${stock.batch ||"No batch"} Â· ${stock.qty} left${stock.expDate ? ` Â· exp ${stock.expDate}` :""}${isExpired(stock.expDate) ?" (expired)" :""}`,
 disabled: isExpired(stock.expDate) && !allowExpiredSale,
 }));
 if (line.batch && !choices.some((choice) => choice.value === line.batch)) {
 choices.unshift({ value: line.batch, label: `${line.batch} Â· not in stock`, disabled: true });
 }
 return choices.length > 0
 ? choices
 : [{ value:"", label: line.itemName ?"No stock" :"Choose an item", disabled: true }];
 }

 function lineWarnings(line: LineDraft) {
   const warnings: { level: "error" | "warn"; msg: string }[] = [];
   const stock = (batches[line.itemName] ?? []).find((s) => s.batch === line.batch);
   if (line.batch && isExpired(stock?.expDate ?? line.expDate)) {
     warnings.push({ level: "error", msg: `Batch ${line.batch || "â€”"} is expired` });
   } else if (stock?.expDate) {
     const days = Math.ceil((new Date(stock.expDate).getTime() - Date.now()) / 86_400_000);
     if (days >= 0 && days <= expiryAlertDays) {
       warnings.push({ level: "warn", msg: `Expires in ${days} day${days === 1 ? "" : "s"}` });
     }
   }
   if (stock && line.itemName) {
     const item = items.find((i) => i.name === line.itemName);
     const remaining = stock.qty - num(line.qty);
     if (item?.reorderLevel && remaining < item.reorderLevel) {
       warnings.push({ level: "warn", msg: `Stock after sale: ${remaining} (reorder at ${item.reorderLevel})` });
     }
   }
   return warnings;
 }

 const lineIssues = rows.map((line) => {
   const issues: string[] = [];
   if (!line.itemName.trim()) issues.push("Item is required.");
   if (num(line.qty) <= 0) issues.push("Qty must be greater than 0.");
   if (line.pack && !PACK_RE.test(line.pack.trim())) issues.push("Pack must be like 10*10 (numbers and * only).");
   if (num(line.rate) < 0) issues.push("Rate cannot be negative.");
   return issues;
 });
 const hasLineErrors = !isManual && lineIssues.some((issues) => issues.length > 0);

 const payload = JSON.stringify(
 isManual
 ? []
 : rows.map((line) => ({
 itemName: line.itemName,
 pack: line.pack,
 qty: num(line.qty),
 totalUnits: line.totalUnits ==="" ? null : num(line.totalUnits),
 batch: line.batch,
 mrp: line.mrp ==="" ? null : num(line.mrp),
 expDate: line.expDate ==="" ? null : line.expDate,
 rate: num(line.rate),
 discount: num(line.discount),
 vat: num(line.vat),
 free: line.free ==="" ? null : num(line.free),
 hsnCode: line.hsnCode,
 }))
 );

 return (
 <div onSubmitCapture={() => { setLinesTouched(true); setSubmitAttempted(true); }}>
 <AppForm form={form} className="space-y-5">
 {invoice ? <input type="hidden" name="id" value={invoice.id} /> : null}
 <input type="hidden" name="lines" value={payload} />
 <RequiredFieldsNote />

 <div className="grid gap-4 sm:grid-cols-2">
 {isQuick ? (
 <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
 Quick invoices are posted to the built-in <strong>QuickInvoice</strong> account,
 so no customer needs to be created. Fill in the customer details below.
 </div>
 ) : (
 <Field label="Billed to" htmlFor="accountId" error={fieldError(form, "accountId")} required>
 <Select {...bind(form, "accountId")}>
 <option value="">Choose an accountâ€¦</option>
 {accounts.map((account) => (
 <option key={account.id} value={account.id}>
 {account.name} ({account.code})
 </option>
 ))}
 </Select>
 </Field>
 )}

 <Field label="Type" htmlFor="invoiceType" error={fieldError(form, "invoiceType")} required>
 <Select {...bind(form, "invoiceType")}>
 <option value="1">Invoice</option>
 <option value="2">Quick</option>
 <option value="3">Manual</option>
 <option value="4">Expense</option>
 </Select>
 </Field>
 </div>

 <div className="grid gap-4 sm:grid-cols-2">
 <Field label="Invoice date" htmlFor="invoiceDate" error={fieldError(form, "invoiceDate")} required>
 <Input {...bind(form, "invoiceDate")} type="date" />
 </Field>

 <Field label="Client / patient" htmlFor="client" error={fieldError(form, "client")} required={type === "2"}>
 <Input {...bind(form, "client")} placeholder={type === "2" ? "Quick invoice customer name" : "Optional name"} />
 </Field>
 {type ==="2" ? (
 <>
 <Field label="Quick customer phone" htmlFor="clientPhone" error={fieldError(form, "clientPhone")} required={type === "2"}><Input {...bind(form, "clientPhone")} placeholder="Phone number" /></Field>
 <Field label="Quick customer address" htmlFor="clientAddress" error={fieldError(form, "clientAddress")}><Input {...bind(form, "clientAddress")} placeholder="Optional" /></Field>
 <Field label="Quick customer email" htmlFor="clientEmail" error={fieldError(form, "clientEmail")} hint="Must be a valid email if provided"><Input {...bind(form, "clientEmail")} type="email" placeholder="Optional" /></Field>
 </>
 ) : null}
 </div>

 {isManual ? (
 <div className="grid gap-4 sm:grid-cols-3">
 <Field label="Amount" htmlFor="amount" error={fieldError(form, "amount")} required hint="Must be greater than 0"><Input {...bind(form, "amount")} type="number" step="0.01" min="0" placeholder="0.00" /></Field>
 <Field label="Markup %" htmlFor="markup" error={fieldError(form, "markup")}><Input {...bind(form, "markup")} type="number" step="0.01" min="0" /></Field>
 <Field label="Discount %" htmlFor="discountPct" error={fieldError(form, "discountPct")}><Input {...bind(form, "discountPct")} type="number" step="0.01" min="0" max="100" /></Field>
 <p className="text-xs text-[var(--text-muted)] sm:col-span-3">
 Manual invoices carry an amount, a markup percentage and a discount percentage
 instead of item lines.
 </p>
 </div>
 ) : null}

 {!isManual ? (
 <>
 <div className="space-y-3">
 <div className="flex items-center justify-between gap-3">
 <div>
 <p className="text-sm font-semibold text-[var(--text)]">Line items <span className="text-rose-600">*</span></p>
 <p className="text-xs text-[var(--text-muted)]">Select an item; pack, units, MRP and rate fill automatically.</p>
 </div>
 <button type="button" onClick={addRow} className={buttonClasses("outline")}>
 <Plus size={16} />
 Add line
 </button>
 </div>

 {rows.map((line, index) => {
 const amounts = lineAmounts(line);
 const issues = showLineErrors ? lineIssues[index] ?? [] : [];
 const warnings = lineWarnings(line);
 return (
 <div key={index} className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-4">
 <div className="mb-3 flex items-center justify-between gap-3">
 <div className="flex items-center gap-2">
 <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[var(--surface-alt)] px-2 text-[11px] font-semibold text-[var(--text-muted)]">{index + 1}</span>
 <p className="text-sm font-medium text-[var(--text)]">{line.itemName.trim() || ("Line item " + (index + 1))}</p>
 </div>
 <div className="flex items-center gap-3">
 <span className="text-sm font-semibold text-[var(--text)]">{formatMoney(amounts.amount)}</span>
 <button
 type="button"
 onClick={() => removeRow(index)}
 className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600"
 aria-label={"Remove line " + (index + 1)}
 title="Remove line"
 >
 <Trash2 size={15} />
 </button>
 </div>
 </div>

 <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
 <div className="sm:col-span-2">
 <label className="mb-1.5 block text-xs font-medium text-[var(--text)]">Item <span className="text-rose-600">*</span></label>
 <Input
 list="invoice-items"
 value={line.itemName}
 onChange={(event) => pickItem(index, event.currentTarget.value)}
 onBlur={() => setLinesTouched(true)}
 placeholder="Search/select item name"
 aria-label={"Item name, line " + (index + 1)}
 />
 {issues.includes("Item is required.") ? <p className="mt-1 text-xs font-medium text-rose-700">Item is required.</p> : null}
 </div>

 <div>
 <label className="mb-1.5 block text-xs font-medium text-[var(--text)]">Batch</label>
 <Select
 value={line.batch}
 onChange={(event) => pickBatch(index, line.itemName, event.currentTarget.value)}
 disabled={!line.itemName}
 aria-label={"Batch, line " + (index + 1)}
 >
 {batchChoices(line).map((choice) => (
 <option key={choice.value} value={choice.value} disabled={choice.disabled}>
 {choice.label}
 </option>
 ))}
 </Select>
 </div>

 <div>
 <label className="mb-1.5 block text-xs font-medium text-[var(--text)]">Qty <span className="text-rose-600">*</span></label>
 <Input
 type="number"
 step="0.001"
 min="0"
 value={line.qty}
 onChange={(event) => updateRow(index, { qty: event.currentTarget.value })}
 onBlur={() => setLinesTouched(true)}
 aria-label={"Quantity, line " + (index + 1)}
 />
 {issues.includes("Qty must be greater than 0.") ? <p className="mt-1 text-xs font-medium text-rose-700">Qty must be greater than 0.</p> : null}
 </div>

 <div>
 <label className="mb-1.5 block text-xs font-medium text-[var(--text)]">Rate</label>
 <Input
 type="number"
 step="0.01"
 min="0"
 value={line.rate}
 onChange={(event) => updateRow(index, { rate: event.currentTarget.value })}
 onBlur={() => setLinesTouched(true)}
 aria-label={"Rate, line " + (index + 1)}
 />
 {issues.includes("Rate cannot be negative.") ? <p className="mt-1 text-xs font-medium text-rose-700">Rate cannot be negative.</p> : null}
 </div>

 <div>
 <label className="mb-1.5 block text-xs font-medium text-[var(--text)]">Disc %</label>
 <Input
 type="number"
 step="0.01"
 min="0"
 max="100"
 value={line.discount}
 onChange={(event) => updateRow(index, { discount: event.currentTarget.value })}
 aria-label={"Discount percent, line " + (index + 1)}
 />
 </div>

 <div>
 <label className="mb-1.5 block text-xs font-medium text-[var(--text)]">GST %</label>
 <Input
 type="number"
 step="0.01"
 min="0"
 max="100"
 value={line.vat}
 onChange={(event) => updateRow(index, { vat: event.currentTarget.value })}
 aria-label={"GST percent, line " + (index + 1)}
 />
 </div>

 <div>
 <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">Pack</label>
 <Input value={line.pack} readOnly tabIndex={-1} placeholder="Auto" className="bg-[var(--surface)] text-[var(--text-muted)]" aria-label={"Pack, line " + (index + 1)} />
 </div>

 <div>
 <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">Units</label>
 <Input type="number" min="0" step="1" value={line.totalUnits} readOnly tabIndex={-1} placeholder={packFactor(line.pack) ? String(Math.trunc(num(line.qty) * (packFactor(line.pack) ?? 0))) : "Auto"} className="bg-[var(--surface)] text-[var(--text-muted)]" aria-label={"Units, line " + (index + 1)} />
 </div>

 <div>
 <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">MRP</label>
 <Input type="number" step="0.01" min="0" value={line.mrp} readOnly tabIndex={-1} placeholder="Auto" className="bg-[var(--surface)] text-[var(--text-muted)]" aria-label={"MRP, line " + (index + 1)} />
 </div>

 <div className="flex items-end">
 <div className="w-full rounded-md border border-dashed border-[var(--border)] bg-[var(--surface-alt)] px-3 py-2 text-sm">
 <p className="text-[11px] uppercase tracking-wide text-[var(--text-muted)]">Line amount</p>
 <p className="font-semibold text-[var(--text)]">{formatMoney(amounts.amount)}</p>
 </div>
 </div>
 </div>

 {warnings.length > 0 ? (
 <div className="mt-3 flex flex-wrap gap-2">
 {warnings.map((w) => (
 <span key={w.msg} className={w.level === "error" ? "inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700" : "inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700"}>
 {w.msg}
 </span>
 ))}
 </div>
 ) : null}
 </div>
 );
 })}
 </div>

 <datalist id="invoice-items">
 {visibleItems.map((item) => (
 <React.Fragment key={item.name}>
 <option value={item.name} />
 {item.barcode ? <option value={item.barcode} label={item.name} /> : null}
 </React.Fragment>
 ))}
 </datalist>
 </>
 ) : null}

 {showLineErrors && hasLineErrors ? (
 <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
 <p className="font-medium">Fix the line item errors before saving.</p>
 <ul className="mt-1 list-disc space-y-0.5 pl-5">
 {lineIssues.flatMap((issues, index) => issues.map((issue) => <li key={index + "-" + issue}>{"Line " + (index + 1) + ": " + issue}</li>))}
 </ul>
 </div>
 ) : null}

 <div className="grid gap-4 sm:grid-cols-2">
 <div className="space-y-4">
 <Field label="Amount received now" htmlFor="amountPaid" error={fieldError(form, "amountPaid")} hint="0 or more"><Input {...bind(form, "amountPaid")} type="number" step="0.01" min="0" /></Field>
 <Field label="Receipt no." htmlFor="receiptNo"><Input id="receiptNo" name="receiptNo" placeholder="If money received" /></Field>
 <Field label="Memo" htmlFor="memo" error={fieldError(form, "memo")}><Textarea {...bind(form, "memo")} placeholder="Optional notes for this invoice" /></Field>
 </div>

 <div className="h-fit rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm">
 <dl className="space-y-2">
 <div className="flex justify-between"><dt className="text-[var(--text-muted)]">Total</dt><dd className="font-medium text-[var(--text)]">{formatMoney(totals.total)}</dd></div>
 {shopStateCode && accountStateCodes?.[accountId] && shopStateCode !== accountStateCodes[accountId] ? (
 <div className="flex justify-between"><dt className="text-[var(--text-muted)]">IGST</dt><dd className="font-medium text-[var(--text)]">{formatMoney(totals.vat)}</dd></div>
 ) : shopStateCode && accountStateCodes?.[accountId] ? (<>
 <div className="flex justify-between"><dt className="text-[var(--text-muted)]">CGST</dt><dd className="font-medium text-[var(--text)]">{formatMoney(round2(totals.vat / 2))}</dd></div>
 <div className="flex justify-between"><dt className="text-[var(--text-muted)]">SGST</dt><dd className="font-medium text-[var(--text)]">{formatMoney(round2(totals.vat / 2))}</dd></div>
 </>) : (
 <div className="flex justify-between"><dt className="text-[var(--text-muted)]">GST</dt><dd className="font-medium text-[var(--text)]">{formatMoney(totals.vat)}</dd></div>
 )}
 <div className="flex justify-between"><dt className="text-[var(--text-muted)]">Discount</dt><dd className="font-medium text-[var(--text)]">- {formatMoney(totals.discount)}</dd></div>
 <div className="flex justify-between border-t border-[var(--border)] pt-2"><dt className="font-semibold text-[var(--text)]">Invoice amount</dt><dd className="font-semibold text-[var(--text)]">{formatMoney(totals.invoiceAmount)}</dd></div>
 <div className="flex justify-between"><dt className="text-[var(--text-muted)]">Balance</dt><dd className={totals.balance > 0 ? "font-semibold text-amber-700" : "font-semibold text-[var(--color-teal)]"}>{formatMoney(totals.balance)}</dd></div>
 </dl>
 {type === "4" ? <p className="mt-3 text-xs text-[var(--text-muted)]">Expenses are saved as paid with a zero balance.</p> : null}
 </div>
 </div>

 {state.errors?.lines?.length ? (
 <ul role="alert" className="space-y-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
 {state.errors.lines.map((message) => (<li key={message}>{message}</li>))}
 </ul>
 ) : null}
 {state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}

 <div className="flex items-center gap-2">
 <Button type="submit" disabled={form.isSubmitting || !form.isValid}>
 <Save size={16} />
 {form.isSubmitting ? "Saving..." : invoice ? "Save changes" : "Save invoice"}
 </Button>
 {invoice ? <Link href="/invoices" className={buttonClasses("outline")}><X size={16} />Cancel</Link> : null}
 </div>

 <p className="text-xs text-[var(--text-muted)]">Pack, units and MRP are filled from the selected item/batch (read-only). Batch defaults to the earliest expiry that is still sellable.</p>
 </AppForm>
 </div>
 );
}


