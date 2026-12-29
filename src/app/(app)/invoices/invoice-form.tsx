"use client";

import React from"react";
import Link from"next/link";
import { useActionState, useCallback, useEffect, useMemo, useRef, useState } from"react";
import { AlertTriangle, Eye, EyeOff, Plus, Save, Trash2, X } from "lucide-react";
import { useIsMobile, MobileLineCard, MobileRow, MobileField, MobileValue, MobileAddLine } from "@/components/ui/mobile-line-editor";
import * as yup from "yup";

import { BarcodeScannerButton } from"@/components/ui/barcode-scanner";
import { Button, buttonClasses } from"@/components/ui/button";
import { VoiceFormFill } from"@/components/ui/voice-form-fill";
import { Field, Input, RequiredFieldsNote, Select, Textarea } from "@/components/ui/form-controls";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { QuickAddModal, type QuickAddField } from "@/components/ui/quick-add-modal";
import { AppForm, bind, defaultFormData, fieldError, FormError, useServerForm } from "@/components/ui/app-form";
import { useLabels } from"@/components/labels-context";
import { dateInput, formatMoney } from"@/lib/utils";
import { itemPrice, lineSavings, priceFromStored, repriceLine } from "@/lib/line-pricing";
import { computeInvoiceProfit, MIN_PROFIT_PCT, type ProfitLine } from "@/lib/invoice-profit";
import { parseFormVoice, type VoiceFormFill as VoiceFormFillData } from "@/lib/voice-commands";
import { bestVoiceMatch } from "@/lib/voice-match";
import { paymentMethodLabel, tenderMethods } from "@/lib/validation";

import { lookupItemCost, lookupItemDefaults, lookupStockItemByBarcode, searchStockItems } from"../items/actions";
import { quickAddAccount, searchAccounts } from "../quick-add-actions";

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
 rateTyped?: boolean;
};

export type StockBatch = { batch: string; qty: number; expDate: string; mrp: number; reorderLevel?: number };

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
const costKey = (name: string, batch: string) => `${name.trim().toLowerCase()}\0${batch.trim()}`;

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
  payMethod: yup.string(),
  receiptNo: yup.string().max(50, "Receipt number is too long"),
  memo: yup.string().max(500, "Memo is too long"),
  lines: yup.string(),
});

function lineAmounts(line: LineDraft) {
 const billableQty = Math.max(num(line.qty) - num(line.free), 0);
 const amount = round2(billableQty * num(line.rate));
 const vat = round2((amount * num(line.vat)) / 100);
 const discount = lineSavings(line.mrp, line.rate, billableQty);
 return { amount, vat, discount };
}
function packFactor(pack: string) { const match = /^\s*(\d+(?:\.\d+)?)\s*[*xX]\s*(\d+(?:\.\d+)?)\s*$/.exec(pack); return match ? Number(match[1]) * Number(match[2]) : null; }

export function InvoiceForm({
 invoice,
 lines,
 accounts,
 items,
 batches,
 costRates = {},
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
 items: { name: string; pack: string | null; barcode?: string | null; reorderLevel?: number; source?: string; salt?: string | null }[];
 batches: Record<string, StockBatch[]>;
 /** Latest purchase rate per item + batch (costKey), used for live profit. */
 costRates?: Record<string, number>;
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
 const [rows, setRows] = useState<LineDraft[]>(lines.length > 0 ? lines.map((line) => priceFromStored(line)) : [{ ...emptyLine }]);
 const [showProfit, setShowProfit] = useState(false);
 const [extraCosts, setExtraCosts] = useState<Record<string, number>>({});
 const requestedCosts = useRef(new Set<string>());
 const labels = useLabels();
 const isMobile = useIsMobile();
 const [linesTouched, setLinesTouched] = useState(false);
 const [submitAttempted, setSubmitAttempted] = useState(false);
 const [localAccounts, setLocalAccounts] = useState(accounts);
 const [addAccountOpen, setAddAccountOpen] = useState(false);
 const [addAccountSearch, setAddAccountSearch] = useState("");
 const [searchResults, setSearchResults] = useState<typeof items>([]);
 const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
 const lastQuery = useRef("");

 // Voice assistant handoff: read sessionStorage data once on mount
 const voiceApplied = useRef(false);
 useEffect(() => {
  if (voiceApplied.current || invoice?.id) return;
  try {
   const raw = sessionStorage.getItem("voice_form_data");
   if (!raw) return;
   sessionStorage.removeItem("voice_form_data");
   voiceApplied.current = true;
   const data = JSON.parse(raw) as VoiceFormFillData;
   const timer = setTimeout(() => applyVoiceData(data), 0);
   return () => clearTimeout(timer);
  } catch {}
 // eslint-disable-next-line react-hooks/exhaustive-deps
 }, []);

 const doSearch = useCallback((query: string) => {
  if (searchTimer.current) clearTimeout(searchTimer.current);
  lastQuery.current = query;
  if (query.length < 3) { setSearchResults([]); return; }
  searchTimer.current = setTimeout(() => {
   searchStockItems(query).then((results) => { if (lastQuery.current === query) setSearchResults(results); });
  }, 300);
 }, []);

 // Only items with stock on hand are offered in the invoice picker, search, barcode and voice matching.
 const allItems = useMemo(() => {
  const seen = new Set(items.map((i) => i.name));
  return [...items, ...searchResults.filter((r) => !seen.has(r.name))];
 }, [items, searchResults]);

 // Fallback lookup for item+batch pairs absent from the preloaded valuation map.
 function loadCost(name: string, batch: string) {
  if (!name) return;
  const key = costKey(name, batch);
  if (key in costRates || requestedCosts.current.has(key)) return;
  requestedCosts.current.add(key);
  lookupItemCost(name, batch)
   .then((rate) => setExtraCosts((current) => ({ ...current, [key]: rate })))
   .catch(() => requestedCosts.current.delete(key));
 }

 const costOf = useCallback((line: LineDraft): number | undefined => {
  if (!line.itemName.trim()) return undefined;
  const key = costKey(line.itemName, line.batch);
  if (key in costRates) return costRates[key];
  return key in extraCosts ? extraCosts[key] : undefined;
 }, [costRates, extraCosts]);

 useEffect(() => {
  rows.forEach((line) => loadCost(line.itemName, line.batch));
 // eslint-disable-next-line react-hooks/exhaustive-deps
 }, []);

 const profit = useMemo(() => computeInvoiceProfit(
  rows.map((line) => ({
   itemName: line.itemName,
   qty: num(line.qty),
   free: line.free === "" ? null : num(line.free),
   rate: num(line.rate),
   vat: num(line.vat),
   costRate: costOf(line),
  }))
 ), [rows, costOf]);

 const lowMarginLines = profit.lines
  .map((line, index) => ({ line, index }))
  .filter((entry) => entry.line.belowMin);
 function profitLabel(line: ProfitLine | undefined) {
  if (!line || line.profit == null || line.pct == null) return "—";
  return `${formatMoney(line.profit)} (${line.pct}%)`;
 }

 const form = useServerForm<Record<string, string>>({
   initialValues: {
     id: invoice?.id ?? "",
     accountId: invoice?.accountId ?? "",
     client: invoice?.client ?? "",
     clientPhone: quickPhone ?? "",
     clientAddress: quickAddress ?? "",
     clientEmail: quickEmail ?? "",
     invoiceType: String(invoice?.invoiceType ?? 1),
     invoiceDate: invoice?.invoiceDate ?? dateInput(new Date()),
     amount: invoice?.amount ? String(invoice.amount) : "",
     markup: invoice?.markup ? String(Math.round(invoice.markup * 100) / 100) : "0",
     discountPct: invoice?.discountPct ? String(Math.round(invoice.discountPct * 100) / 100) : "0",
     amountPaid: "0",
     payMethod: "1",
     receiptNo: "",
     memo: invoice?.memo ?? "",
     lines: "[]",
   },
   validationSchema: schema,
   action: formAction,
   state,
   toFormData: (values) => {
     const fd = defaultFormData(values);
     fd.set("lines", payload);
     return fd;
   },
 });

 // Applies spoken invoice details and line items to the open form.
 function applyVoiceData(data: VoiceFormFillData): string {
  const patch: Record<string, string> = {};
  let accountLabel = "";
  if (data.account) {
   const lower = data.account.toLowerCase();
   const match = localAccounts.find((a) => a.name.toLowerCase() === lower)
    ?? localAccounts.find((a) => a.name.toLowerCase().includes(lower) || lower.includes(a.name.toLowerCase()))
    ?? bestVoiceMatch(lower, localAccounts.map((a) => ({ value: a, text: a.name })), 0.62)?.value;
   if (match) { patch.accountId = match.id; accountLabel = match.name; }
   else if ((data.invoiceType ?? String(form.values.invoiceType ?? "1")) === "2") {
    patch.client = data.account;
    accountLabel = data.account;
   }
  }
  if (data.client) patch.client = data.client;
  if (data.invoiceType) patch.invoiceType = data.invoiceType;
  if (data.date) patch.invoiceDate = data.date;
  if (data.invoiceNumber) patch.invoiceNumber = data.invoiceNumber;
  if (data.memo) patch.memo = data.memo;
  if (Object.keys(patch).length > 0) form.setValues({ ...form.values, ...patch }, true);

  const items = data.items ?? [];
  if (items.length === 0) {
   const filled = [accountLabel ? `customer ${accountLabel}` : "", data.client ? `patient ${data.client}` : "", data.date ? `date ${data.date}` : "", data.invoiceNumber ? `number ${data.invoiceNumber}` : "", data.memo ? "memo" : ""].filter(Boolean);
   return filled.length > 0 ? `Filled ${filled.join(", ")}.` : "Nothing recognized — try saying a customer name, patient, and item lines.";
  }

  const notFound: string[] = [];
  const matched: { item: typeof items[0]; match: typeof allItems[0]; }[] = [];
  for (const item of items) {
   const normalized = item.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
   const hit = allItems.find((i) => i.name.toLowerCase() === item.name.toLowerCase())
    ?? allItems.find((i) => i.barcode && i.barcode === item.name)
    ?? allItems.find((i) => i.name.toLowerCase().includes(normalized) || (normalized.length > 2 && normalized.includes(i.name.toLowerCase())))
    ?? bestVoiceMatch(item.name, allItems.map((i) => ({ value: i, text: i.name })), 0.68)?.value;
   if (hit) matched.push({ item, match: hit });
   else notFound.push(item.name);
  }

  if (matched.length === 0 && notFound.length > 0) {
   const filled = [accountLabel ? `customer ${accountLabel}` : "", data.client ? `patient ${data.client}` : ""].filter(Boolean);
   return (filled.length > 0 ? `Filled ${filled.join(", ")}. ` : "") + `Item${notFound.length > 1 ? "s" : ""} not found: ${notFound.join(", ")}. Check spelling or add the item first.`;
  }

  const newRows: LineDraft[] = matched.map(({ item, match }) => {
   const batch = defaultBatch(batches[match.name] ?? []);
   const factor = match.pack ? packFactor(match.pack) : null;
   const qty = item.qty ?? 1;
   return {
    ...emptyLine,
    itemName: match.name,
    pack: match.pack ?? "",
    batch,
    qty: String(qty),
    totalUnits: factor ? String(Math.trunc(qty * factor)) : "",
    rate: item.rate != null ? String(item.rate) : "",
    discount: item.discount != null ? String(item.discount) : "",
   };
  });
  if (newRows.length > 0) {
   setRows(newRows);
   setLinesTouched(false);
  }

  setTimeout(() => {
   newRows.forEach((row) => loadCost(row.itemName, row.batch));
   newRows.forEach((row, index) => {
    lookupItemDefaults(row.itemName, row.batch).then((defaults) => {
     if (!defaults) return;
     setRows((current) => current.map((existing, i) => {
      if (i !== index || existing.itemName !== row.itemName) return existing;
      const stockBatch = (batches[row.itemName] ?? []).find((s) => s.batch === row.batch);
      const mrpNum = stockBatch?.mrp ?? defaults.defaultMrp ?? defaults.defaultRate ?? 0;
      const base: LineDraft = {
       ...existing,
       mrp: String(mrpNum),
       vat: String(Math.max(defaults.invoiceMarkup ?? 0, 0)),
       expDate: stockBatch?.expDate ?? existing.expDate,
      };
      if (existing.rate !== "") return repriceLine(base, { rate: existing.rate });
      if (existing.discount !== "" && num(existing.discount) > 0) return repriceLine(base, { discount: existing.discount });
      const price = itemPrice(mrpNum, 0, defaults.invoiceDiscount ?? 0);
      return repriceLine(base, { rate: String(price.rate), discount: String(price.discount) });
     }));
    }).catch(() => undefined);
   });
  }, 0);

  const filled = [
   accountLabel ? `customer ${accountLabel}` : "",
   data.client ? `patient ${data.client}` : "",
   data.date ? `date ${data.date}` : "",
   data.invoiceNumber ? `number ${data.invoiceNumber}` : "",
   newRows.length > 0 ? `${newRows.length} item${newRows.length > 1 ? "s" : ""}` : "",
  ].filter(Boolean);
  const warning = notFound.length > 0 ? ` Not found: ${notFound.join(", ")}.` : "";
  return `Filled ${filled.join(", ")}.${warning}`;
 }

 const amountPaid = String(form.values.amountPaid ?? "0");
 const type = String(form.values.invoiceType ?? "1");
 const accountId = String(form.values.accountId ?? "");
 const manualAmount = String(form.values.amount ?? "");
 const manualMarkup = String(form.values.markup ?? "0");
 const manualDiscount = String(form.values.discountPct ?? "0");
 const isQuick = type === "2";
 const isManual = type === "3";
 const profitBlocked = !isManual && type !== "4" && profit.belowMin;
 const showLineEditor = !isManual;
 const showLineErrors = linesTouched || submitAttempted || state.status === "error";
 const allowedItems = accountId ? restrictions[accountId] : undefined;
 const visibleItems = allowedItems && allowedItems.length > 0 ? allItems.filter((item) => allowedItems.includes(item.name)) : allItems;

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
 const invoiceAmount = round2(total + vat);
 const balance = round2(invoiceAmount - num(amountPaid));
 return { total, vat, discount, invoiceAmount, balance };
 }, [rows, amountPaid, isManual, manualAmount, manualMarkup, manualDiscount]);

 function updateRow(index: number, patch: Partial<LineDraft>) {
 setRows((current) =>
 current.map((row, rowIndex) => {
 if (rowIndex !== index) return row;
 const next = {
 ...repriceLine(row, patch),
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
 const stockBatch = (batches[name] ?? []).find((s) => s.batch === batch);
 loadCost(name, batch);
 lookupItemDefaults(name, batch)
 .then((defaults) => {
 setRows((current) =>
 current.map((row, rowIndex) => {
 if (rowIndex !== index || row.itemName !== name) return row;
 const batchMrp = stockBatch?.mrp ?? 0;
 const mrpNum = batchMrp > 0 ? batchMrp : (defaults?.defaultMrp || defaults?.defaultRate || 0);
 // Selling rate starts at MRP; only a configured item discount lowers it.
 const price = itemPrice(mrpNum, 0, defaults?.invoiceDiscount ?? 0);
 const vat = row.vat !== "" ? row.vat : String(Math.max(defaults?.invoiceMarkup ?? 0, 0));
 // Anything typed while the lookup was in flight wins over the defaults.
 if (row.rate !== "") return { ...repriceLine(row, { mrp: price.mrp }), vat };
 if (row.discount !== "") return { ...repriceLine({ ...row, mrp: price.mrp }, { discount: row.discount }), vat };
 return { ...row, ...price, vat };
 })
 );
 })
 .catch(() => undefined);
 }

 function addRow() {
 setRows((current) => [...current, { ...emptyLine }]);
 }

 const [scanMsg, setScanMsg] = useState("");
 async function scanBarcode(code: string) {
 setScanMsg("");
 const lc = code.toLowerCase();
 const local = allItems.find((i) => i.barcode === code) ?? allItems.find((i) => i.name.toLowerCase() === lc);
 const name = local ? local.name : (await lookupStockItemByBarcode(code))?.name ?? null;
 if (!name) { setScanMsg(`No stock item found for "${code}". Add it with a purchase bill first.`); return; }
 const idx = rows.findIndex((r) => !r.itemName);
 if (idx >= 0) { pickItem(idx, name); } else { setRows((cur) => [...cur, { ...emptyLine }]); setTimeout(() => pickItem(rows.length, name), 50); }
 }

 function removeRow(index: number) {
 setRows((current) =>
 current.length === 1
 ? [{ ...emptyLine }]
 : current.filter((_, rowIndex) => rowIndex !== index)
 );
 }

 function pickItem(index: number, rawName: string) {
 const byBarcode = rawName ? allItems.find((i) => i.barcode && i.barcode === rawName) : undefined;
 const name = byBarcode ? byBarcode.name : rawName;
 doSearch(name);
 const item = byBarcode ?? allItems.find((candidate) => candidate.name === name);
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
 label: `${stock.batch || "No batch"} · ${stock.qty} left${stock.mrp > 0 ? ` · MRP ${stock.mrp}` : ""}${stock.expDate ? ` · exp ${stock.expDate}` : ""}${isExpired(stock.expDate) ? " (expired)" : ""}`,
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
     const item = allItems.find((i) => i.name === line.itemName);
     const remaining = stock.qty - num(line.qty);
     if (item?.reorderLevel && remaining < item.reorderLevel) {
       warnings.push({ level: "warn", msg: `Stock after sale: ${remaining} (reorder at ${item.reorderLevel})` });
     }
   }
   return warnings;
 }

 const itemCounts = new Map<string, number>();
 rows.forEach((r) => { const k = r.itemName.trim().toLowerCase(); if (k) itemCounts.set(k, (itemCounts.get(k) ?? 0) + 1); });
 const lineIssues = rows.map((line) => {
   const issues: string[] = [];
   if (!line.itemName.trim()) issues.push(`${labels.ITEM} is required.`);
   else if ((itemCounts.get(line.itemName.trim().toLowerCase()) ?? 0) > 1) issues.push("Duplicate item — consider merging lines.");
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
 discount: 0, // already reflected in rate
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
 {!invoice ? (
 <VoiceFormFill<VoiceFormFillData>
 parse={parseFormVoice}
 onApply={applyVoiceData}
 guide="invoices-voice-fill"
 />
 ) : null}

 <div className="grid gap-4 sm:grid-cols-2">
 {isQuick ? (
 <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
 Quick invoices are posted to the built-in <strong>QuickInvoice</strong> account,
 so no customer needs to be created. Fill in the customer details below.
 </div>
 ) : (
 <Field label="Billed to" htmlFor="accountId" error={fieldError(form, "accountId")} required>
 <SearchableSelect {...bind(form, "accountId")} placeholder="Search customer..." options={localAccounts.map((a) => ({ value: a.id, label: a.name, detail: a.code }))} onAdd={(q) => { setAddAccountSearch(q); setAddAccountOpen(true); }} addLabel="Add customer" onSearch={async (q) => { const r = await searchAccounts("customer", q); return r.map((a) => ({ value: a.id, label: a.name, detail: a.code })); }} />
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
 <Field label={`${labels.MARKUP} %`} htmlFor="markup" error={fieldError(form, "markup")}><Input {...bind(form, "markup")} type="number" step="0.01" min="0" /></Field>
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
 {!isMobile && <p className="text-xs text-[var(--text-muted)]">Pack, units and MRP fill from selected item (read-only).</p>}
 </div>
 <div className="flex flex-wrap items-center gap-2">
 <button
  type="button"
  onClick={() => setShowProfit((value) => !value)}
  aria-expanded={showProfit}
  data-guide="invoices-profit-toggle"
  className={buttonClasses("outline", `px-3 py-2 text-xs ${profit.belowMin && !showProfit ? "border-rose-300 bg-rose-50 text-rose-700" : ""}`)}
 >
  {showProfit ? <EyeOff size={14} /> : <Eye size={14} />}
  {showProfit ? "Hide profit" : "Show profit"}
  {profit.belowMin ? <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">Below {MIN_PROFIT_PCT}%</span> : null}
 </button>
 <BarcodeScannerButton onScan={scanBarcode} />
 {!isMobile && <button type="button" onClick={addRow} className={buttonClasses("outline")}><Plus size={16} />Add line</button>}
 </div>
 </div>
 {showProfit && !isManual && type !== "4" ? (
 <div
  data-guide="invoices-profit-panel"
  role={profitBlocked ? "alert" : undefined}
  className={`rounded-lg border px-3 py-2.5 text-xs ${profitBlocked ? "border-rose-300 bg-rose-50 text-rose-800" : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"}`}
 >
  <div className="flex flex-wrap items-center justify-between gap-2">
   <div className="flex items-center gap-2 font-semibold">
    {profitBlocked ? <AlertTriangle size={15} className="text-rose-600" /> : null}
    Estimated profit on this invoice
   </div>
   <div className={`font-bold tabular-nums ${profitBlocked ? "text-rose-700" : "text-[var(--color-teal)]"}`}>
    {profit.hasCostData ? `${formatMoney(profit.profit)} · ${profit.pct ?? "—"}%` : "Purchase cost not recorded yet"}
   </div>
  </div>
  {profit.hasCostData ? (
   <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[var(--text-muted)]">
    <span>Sales (incl. GST): {formatMoney(profit.sales)}</span>
    <span>Cost (last purchase rate + tax): {formatMoney(profit.cost)}</span>
    <span>Minimum margin: {MIN_PROFIT_PCT}%</span>
   </div>
  ) : null}
  {profitBlocked ? (
   <div className="mt-2 border-t border-rose-200 pt-2 text-rose-700">
    <p className="font-semibold">Profit is below {MIN_PROFIT_PCT}% — saving is stopped.</p>
    {lowMarginLines.length > 0 ? (
     <ul className="mt-1 list-disc space-y-0.5 pl-4">
      {lowMarginLines.map(({ line, index }) => (
       <li key={index}>Line {index + 1} ({rows[index]?.itemName || "item"}): {profitLabel(line)}</li>
      ))}
     </ul>
    ) : null}
    <p className="mt-1">Increase the rate or reduce the purchase cost to reach at least {MIN_PROFIT_PCT}% before saving.</p>
   </div>
  ) : null}
  {profit.missingCostCount > 0 ? (
   <p className="mt-1 text-[11px] text-amber-700">
    {profit.missingCostCount} line{profit.missingCostCount > 1 ? "s" : ""} have no recorded purchase cost, so profit is estimated from the priced lines only.
   </p>
  ) : null}
 </div>
) : null}
 {!showProfit && profitBlocked ? (
 <div role="alert" className="flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
  <AlertTriangle size={14} />
  {lowMarginLines.length > 0
   ? `Profit is below ${MIN_PROFIT_PCT}% on ${lowMarginLines.length} line${lowMarginLines.length > 1 ? "s" : ""} — saving is stopped. Click "Show profit" to review.`
   : `Overall profit is below ${MIN_PROFIT_PCT}% — saving is stopped. Click "Show profit" to review.`}
 </div>
) : null}

 {scanMsg && <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">{scanMsg}</p>}

 {isMobile ? (
 /* ── Mobile: card-per-line ── */
 <div className="space-y-3">
 {rows.map((line, index) => {
 const amounts = lineAmounts(line);
 const lineProfit = profit.lines[index];
 const allIssues = [
  ...(showLineErrors ? lineIssues[index] ?? [] : []),
  ...lineWarnings(line).map((w) => w.msg),
  ...(lineProfit?.belowMin ? [`Profit ${profitLabel(lineProfit)} is below ${MIN_PROFIT_PCT}%`] : []),
 ];
 return (
 <MobileLineCard key={index} index={index} amount={formatMoney(amounts.amount + amounts.vat)} onRemove={() => removeRow(index)} issues={allIssues}>
 <MobileField label={labels.ITEM + " *"}>
  <Input list="invoice-items" value={line.itemName} onChange={(e) => pickItem(index, e.currentTarget.value)} onBlur={() => setLinesTouched(true)} placeholder={labels.ITEM} className="h-10 text-sm" />
 </MobileField>
 <MobileField label={labels.CODE}>
  <Select value={line.batch} onChange={(e) => pickBatch(index, line.itemName, e.currentTarget.value)} disabled={!line.itemName} className="h-10 text-sm">
   {batchChoices(line).map((c) => <option key={c.value} value={c.value} disabled={c.disabled}>{c.label}</option>)}
  </Select>
 </MobileField>
 <MobileRow>
  <MobileField label="Qty *"><Input type="number" step="0.001" min="0" value={line.qty} onChange={(e) => updateRow(index, { qty: e.currentTarget.value })} onBlur={() => setLinesTouched(true)} className="h-10 text-sm text-right" /></MobileField>
  <MobileField label="Rate"><Input type="number" step="0.01" min="0" value={line.rate} onChange={(e) => updateRow(index, { rate: e.currentTarget.value })} className="h-10 text-sm text-right" /></MobileField>
 </MobileRow>
 <MobileRow>
  <MobileField label="Disc%"><Input type="number" step="0.01" min="0" max="100" value={line.discount} onChange={(e) => updateRow(index, { discount: e.currentTarget.value })} className="h-10 text-sm text-right" /></MobileField>
  <MobileField label="GST%"><Input type="number" step="0.01" min="0" max="100" value={line.vat} onChange={(e) => updateRow(index, { vat: e.currentTarget.value })} className="h-10 text-sm text-right" /></MobileField>
 </MobileRow>
 <MobileRow>
  <MobileField label="Free"><Input type="number" step="1" min="0" value={line.free} onChange={(e) => updateRow(index, { free: e.currentTarget.value })} className="h-10 text-sm text-right" /></MobileField>
  <MobileField label="MRP / Pack"><MobileValue>{line.mrp ? formatMoney(line.mrp) : "—"} · {line.pack || "—"}</MobileValue></MobileField>
 </MobileRow>
 <MobileRow>
  <MobileField label="Profit"><span className={`block truncate text-xs font-semibold ${lineProfit?.belowMin ? "text-rose-700" : "text-[var(--text)]"}`}>{profitLabel(lineProfit)}</span></MobileField>
  <MobileField label="Cost"><MobileValue>{lineProfit?.cost != null ? formatMoney(lineProfit.cost) : "—"}</MobileValue></MobileField>
 </MobileRow>
 </MobileLineCard>
 );
 })}
 <MobileAddLine onClick={addRow} />
 </div>
 ) : (
 /* ── Desktop: table grid ── */
 <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)]">
 <table className="w-full text-xs">
 <thead>
 <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
 <th className="px-2 py-2 font-semibold">#</th>
 <th className="px-2 py-2 font-semibold min-w-[160px]">{labels.ITEM} *</th>
 <th className="px-2 py-2 font-semibold w-[100px]">{labels.CODE}</th>
 <th className="px-2 py-2 font-semibold text-right w-[150px]">Qty *</th>
 <th className="px-2 py-2 font-semibold text-right w-[65px]">Pack</th>
 <th className="px-2 py-2 font-semibold text-right w-[65px]">Units</th>
 <th className="px-2 py-2 font-semibold text-right w-[150px]">MRP</th>
 <th className="px-2 py-2 font-semibold text-right w-[150px]">Rate</th>
 <th className="px-2 py-2 font-semibold text-right w-[60px]">Free</th>
 <th className="px-2 py-2 font-semibold text-right w-[150px]">Disc%</th>
 <th className="px-2 py-2 font-semibold text-right w-[150px]">GST%</th>
 <th className="px-2 py-2 font-semibold text-right w-[110px]">Profit</th>
 <th className="px-2 py-2 font-semibold text-right w-[90px]">Amount</th>
 <th className="px-2 py-2 w-[32px]"></th>
 </tr>
 </thead>
 <tbody className="divide-y divide-[var(--border)]">
 {rows.map((line, index) => {
 const amounts = lineAmounts(line);
 const lineProfit = profit.lines[index];
 const issues = showLineErrors ? lineIssues[index] ?? [] : [];
 const warnings = lineWarnings(line);
 const hasIssues = issues.length > 0 || warnings.length > 0;
 return (
 <React.Fragment key={index}>
 <tr className={issues.length > 0 || lineProfit?.belowMin ? "bg-rose-50/60" : ""}>
 <td className="px-2 py-1.5 text-center text-[var(--text-muted)] font-medium">{index + 1}</td>
 <td className="px-1 py-1">
 <Input list="invoice-items" value={line.itemName} onChange={(e) => pickItem(index, e.currentTarget.value)} onBlur={() => setLinesTouched(true)} placeholder={labels.ITEM} className="h-8 px-2 text-xs" />
 </td>
 <td className="px-1 py-1">
 <Select value={line.batch} onChange={(e) => pickBatch(index, line.itemName, e.currentTarget.value)} disabled={!line.itemName} className="h-9 min-w-[200px] py-1.5 pl-2 pr-6 text-xs" title={batchChoices(line).find((c) => c.value === line.batch)?.label}>
 {batchChoices(line).map((c) => <option key={c.value} value={c.value} disabled={c.disabled}>{c.label}</option>)}
 </Select>
 </td>
 <td className="px-1 py-1"><Input type="number" step="0.001" min="0" value={line.qty} onChange={(e) => updateRow(index, { qty: e.currentTarget.value })} onBlur={() => setLinesTouched(true)} className="h-8 w-[150px] px-2 text-xs text-right" /></td>
 <td className="px-2 py-1.5 text-right text-[var(--text-muted)]">{line.pack || "—"}</td>
 <td className="px-2 py-1.5 text-right text-[var(--text-muted)]">{line.totalUnits || (packFactor(line.pack) ? String(Math.trunc(num(line.qty) * (packFactor(line.pack) ?? 0))) : "—")}</td>
 <td className="px-2 py-1.5 text-right text-[var(--text-muted)]">{line.mrp ? formatMoney(line.mrp) : "—"}</td>
 <td className="px-1 py-1"><Input type="number" step="0.01" min="0" value={line.rate} onChange={(e) => updateRow(index, { rate: e.currentTarget.value })} className="h-8 w-[150px] px-2 text-xs text-right" /></td>
 <td className="px-1 py-1"><Input type="number" step="1" min="0" value={line.free} onChange={(e) => updateRow(index, { free: e.currentTarget.value })} className="h-8 w-[60px] px-2 text-xs text-right" /></td>
 <td className="px-1 py-1"><Input type="number" step="0.01" min="0" max="100" value={line.discount} onChange={(e) => updateRow(index, { discount: e.currentTarget.value })} className="h-8 w-[150px] px-2 text-xs text-right" /></td>
 <td className="px-1 py-1"><Input type="number" step="0.01" min="0" max="100" value={line.vat} onChange={(e) => updateRow(index, { vat: e.currentTarget.value })} className="h-8 w-[150px] px-2 text-xs text-right" /></td>
 <td className={`px-2 py-1.5 text-right font-medium tabular-nums ${lineProfit?.belowMin ? "text-rose-700" : "text-[var(--text-muted)]"}`} title={lineProfit?.cost != null ? `Cost ${formatMoney(lineProfit.cost)}` : "Purchase cost not recorded"}>{profitLabel(lineProfit)}</td>
 <td className="px-2 py-1.5 text-right font-medium text-[var(--text)]">{formatMoney(amounts.amount + amounts.vat)}</td>
 <td className="px-1 py-1"><button type="button" onClick={() => removeRow(index)} className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600" aria-label={"Remove line " + (index + 1)}><Trash2 size={13} /></button></td>
 </tr>
 {hasIssues ? (
 <tr>
 <td></td>
 <td colSpan={12} className="px-2 pb-1.5">
 <div className="flex flex-wrap gap-1.5">
 {issues.map((issue) => <span key={issue} className="inline-flex items-center rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700">{issue}</span>)}
 {warnings.map((w) => <span key={w.msg} className={w.level === "error" ? "inline-flex items-center rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700" : "inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700"}>{w.msg}</span>)}
 </div>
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
 <Field label="Payment method" htmlFor="payMethod" error={fieldError(form, "payMethod")}>
   <Select {...bind(form, "payMethod")}>
     {tenderMethods.map((value) => <option key={value} value={value}>{paymentMethodLabel[value]}</option>)}
   </Select>
 </Field>
 <Field label="Receipt no." htmlFor="receiptNo"><Input {...bind(form, "receiptNo")} placeholder="If money received" /></Field>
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
 <div className="flex justify-between"><dt className="text-[var(--text-muted)]">{isManual ? "Discount" : "Discount (included in rate)"}</dt><dd className="font-medium text-[var(--text)]">{isManual ? "- " : ""}{formatMoney(totals.discount)}</dd></div>
 <div className="flex justify-between border-t border-[var(--border)] pt-2"><dt className="font-semibold text-[var(--text)]">Invoice amount</dt><dd className="font-semibold text-[var(--text)]">{formatMoney(totals.invoiceAmount)}</dd></div>
 <div className="flex justify-between"><dt className="text-[var(--text-muted)]">Balance</dt><dd className={totals.balance > 0 ? "font-semibold text-amber-700" : "font-semibold text-[var(--color-teal)]"}>{formatMoney(totals.balance)}</dd></div>
 </dl>
 {type === "4" ? <p className="mt-3 text-xs text-[var(--text-muted)]">Expenses are saved as paid with a zero balance.</p> : null}
 </div>
 </div>

 {profitBlocked ? (
 <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
  <p className="flex items-center gap-2 font-semibold"><AlertTriangle size={15} /> Saving stopped: profit is below {MIN_PROFIT_PCT}%.</p>
  <p className="mt-1 font-normal">Increase the rate or reduce the purchase cost to at least {MIN_PROFIT_PCT}% on every priced line before saving this invoice.</p>
 </div>
 ) : null}
 {state.errors?.lines?.length ? (
 <ul role="alert" className="space-y-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
 {state.errors.lines.map((message) => (<li key={message}>{message}</li>))}
 </ul>
 ) : null}
 <FormError state={state} />

 <div className="flex items-center gap-2">
 <Button type="submit" disabled={form.isSubmitting || !form.isValid || profitBlocked}>
 <Save size={16} />
 {form.isSubmitting ? "Saving..." : invoice ? "Save changes" : "Save invoice"}
 </Button>
 {invoice ? <Link href="/invoices" className={buttonClasses("outline")}><X size={16} />Cancel</Link> : null}
 </div>

 <p className="text-xs text-[var(--text-muted)]">Pack, units and MRP fill from the selected item (read-only). Batch defaults to earliest sellable expiry.</p>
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

 </div>
 );
}
