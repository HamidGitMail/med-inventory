"use client";

import React from "react";
import Link from "next/link";
import { useActionState, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Save, Trash2, X } from "lucide-react";
import { useIsMobile, MobileLineCard, MobileRow, MobileField, MobileValue, MobileAddLine } from "@/components/ui/mobile-line-editor";
import * as yup from "yup";

import { BarcodeScannerButton } from "@/components/ui/barcode-scanner";
import { Button, buttonClasses } from "@/components/ui/button";
import { BillImageImport } from "@/components/ui/bill-image-import";
import { VoiceFormFill } from "@/components/ui/voice-form-fill";
import { Field, Input, RequiredFieldsNote, Select, Textarea } from "@/components/ui/form-controls";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { QuickAddModal } from "@/components/ui/quick-add-modal";
import { AppForm, bind, defaultFormData, fieldError, FormError, useServerForm } from "@/components/ui/app-form";
import { useLabels } from"@/components/labels-context";
import { dateInput, formatMoney } from "@/lib/utils";
import { paymentMethodLabel, tenderMethods } from "@/lib/validation";
import { itemPrice, lineSavings, priceFromStored, repriceLine } from "@/lib/line-pricing";
import type { BillImageResult } from "@/lib/bill-image-types";
import { parseFormVoice, type VoiceFormFill as VoiceFormFillData, type VoiceLineItem } from "@/lib/voice-commands";
import { bestVoiceMatch } from "@/lib/voice-match";
import { lookupByBarcode, lookupItemDefaults, searchItems } from "../items/actions";
import { quickAddAccount, quickAddItem, searchAccounts } from "../quick-add-actions";
import { saveBill, type FormState } from "./actions";

type DefaultField = "rate" | "mrp" | "discount" | "vat";

// A bill line's MRP is written to stock, so it is never filled from a rate.
const PRICING = { keepMrpBlank: true };

function applyDefaultFields(row: LineDraft, values: Partial<Record<DefaultField, number>>): LineDraft {
  const autoFilled = new Set(row.autoFilled ?? []);
  const next: LineDraft = { ...row };
  const filled = new Set<DefaultField>();
  (Object.keys(values) as DefaultField[]).forEach((field) => {
    const current = row[field];
    const blank = current === "" || Number(current) === 0;
    if (!blank && !autoFilled.has(field)) return;
    const value = values[field] ?? 0;
    if (value > 0) { next[field] = String(value); filled.add(field); }
    else if (autoFilled.has(field)) { next[field] = ""; }
  });
  next.autoFilled = [...filled];
  return next;
}

type BillDefaults = { id: string; accountId: string; billNumber: string; billType: number; billDate: string; memo: string | null; client: string | null; amount?: number; markup?: number; discountPct?: number } | null;
export type LineDraft = { itemName: string; pack: string; qty: string; totalUnits: string; batch: string; mrp: string; expDate: string; rate: string; discount: string; vat: string; free: string; hsnCode: string; autoFilled?: DefaultField[]; rateTyped?: boolean; listPrice?: number };
const emptyLine: LineDraft = { itemName: "", pack: "", qty: "1", totalUnits: "", batch: "", mrp: "", expDate: "", rate: "", discount: "0", vat: "0", free: "0", hsnCode: "" };
const round2 = (value: number) => Math.round(value * 100) / 100;
const num = (value: string) => { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; };
const PACK_RE = /^\d+\*\d+$/;

function lineAmounts(line: LineDraft) {
  const billableQty = Math.max(num(line.qty) - num(line.free), 0);
  const amount = round2(billableQty * num(line.rate));
  const vat = round2((amount * num(line.vat)) / 100);
  const discount = lineSavings(line.mrp, line.rate, billableQty);
  return { amount, vat, discount };
}
function packFactor(pack: string) { const match = /^\s*(\d+)\s*\*\s*(\d+)\s*$/.exec(pack); return match ? Number(match[1]) * Number(match[2]) : null; }

const schema = yup.object({
  id: yup.string(),
  accountId: yup.string().when("billType", { is: (v: string) => v !== "2", then: (s) => s.trim().required("Choose a distributor"), otherwise: (s) => s }),
  client: yup.string().when("billType", { is: "2", then: (s) => s.trim().required("Quick supplier name is required"), otherwise: (s) => s.max(120) }),
  clientPhone: yup.string().max(30),
  clientAddress: yup.string().max(300),
  clientEmail: yup.string().email("Enter a valid email"),
  billNumber: yup.string().trim().required("Bill number is required").max(60, "Bill number is too long"),
  billType: yup.string().required(),
  billDate: yup.string().required("Bill date is required"),
  amount: yup.string().when("billType", { is: "3", then: (s) => s.required("Bill amount is required").test("gt", "Bill amount must be greater than 0", (v) => Number(v) > 0), otherwise: (s) => s }),
  markup: yup.string().test("num", "Markup cannot be negative", (v) => !v || Number(v) >= 0),
  discountPct: yup.string().test("num", "Discount must be 0-100", (v) => !v || (Number(v) >= 0 && Number(v) <= 100)),
  amountPaid: yup.string().test("num", "Amount paid cannot be negative", (v) => !v || Number(v) >= 0),
  payMethod: yup.string(),
  memo: yup.string().max(500, "Memo is too long"),
  lines: yup.string(),
});

export function BillForm({ bill, lines, accounts, items, restrictions, quickPhone, quickAddress, quickEmail, nextNumber, shopStateCode, accountStateCodes }: { bill: BillDefaults; lines: LineDraft[]; accounts: { id: string; name: string; code: string; stateCode?: string | null }[]; items: { name: string; pack: string | null; barcode?: string | null; source?: string; salt?: string | null }[]; restrictions: Record<string, string[]>; quickPhone: string; quickAddress: string; quickEmail: string; nextNumber: string; shopStateCode?: string; accountStateCodes?: Record<string, string> }) {
  const labels = useLabels();
  const isMobile = useIsMobile();
  const [state, formAction] = useActionState<FormState, FormData>(saveBill, { status: "idle" });
  const [rows, setRows] = useState<LineDraft[]>(lines.length > 0 ? lines.map((line) => priceFromStored(line, PRICING)) : [{ ...emptyLine }]);
  const [linesTouched, setLinesTouched] = useState(false);
  const [localAccounts, setLocalAccounts] = useState(accounts);
  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [addAccountSearch, setAddAccountSearch] = useState("");
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [addItemSearch, setAddItemSearch] = useState("");

  const form = useServerForm<Record<string, string>>({
    initialValues: {
      id: bill?.id ?? "",
      accountId: bill?.accountId ?? "",
      client: bill?.client ?? "",
      clientPhone: quickPhone ?? "",
      clientAddress: quickAddress ?? "",
      clientEmail: quickEmail ?? "",
      billNumber: bill?.billNumber ?? nextNumber,
      billType: String(bill?.billType ?? 1),
      billDate: bill?.billDate ?? dateInput(new Date()),
      amount: bill?.amount ? String(bill.amount) : "",
      markup: bill?.markup ? String(Math.round(bill.markup * 100) / 100) : "0",
      discountPct: bill?.discountPct ? String(Math.round(bill.discountPct * 100) / 100) : "0",
      amountPaid: "0",
      payMethod: "1",
      memo: bill?.memo ?? "",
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

  const amountPaid = String(form.values.amountPaid ?? "0");
  const type = String(form.values.billType ?? "1");
  const accountId = String(form.values.accountId ?? "");
  const manualAmount = String(form.values.amount ?? "");
  const manualMarkup = String(form.values.markup ?? "0");
  const manualDiscount = String(form.values.discountPct ?? "0");
  const isQuick = type === "2";
  const isManual = type === "3";
  const [myMedicinesOnly, setMyMedicinesOnly] = useState(false);
  const [searchResults, setSearchResults] = useState<typeof items>([]);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastQuery = useRef("");

  // Voice assistant handoff: read sessionStorage data once on mount
  const voiceApplied = useRef(false);
  useEffect(() => {
    if (voiceApplied.current || bill?.id) return;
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
      searchItems(query, myMedicinesOnly).then((results) => {
        if (lastQuery.current === query) setSearchResults(results);
      });
    }, 2000);
  }, [myMedicinesOnly]);

  useEffect(() => () => { if (searchTimer.current) clearTimeout(searchTimer.current); }, []);

  const allItems = useMemo(() => {
    const seen = new Set(items.map((i) => i.name));
    return [...items, ...searchResults.filter((r) => !seen.has(r.name))];
  }, [items, searchResults]);

  const allowedItems = accountId ? restrictions[accountId] : undefined;
  const filteredItems = myMedicinesOnly ? allItems.filter((item) => item.source === "item") : allItems;
  const visibleItems = allowedItems && allowedItems.length > 0 ? filteredItems.filter((item) => allowedItems.includes(item.name)) : filteredItems;

  const totals = useMemo(() => {
    if (isManual) {
      const total = round2(Math.max(num(manualAmount), 0));
      const vat = round2((total * Math.max(num(manualMarkup), 0)) / 100);
      const discount = round2(((total + vat) * Math.min(Math.max(num(manualDiscount), 0), 100)) / 100);
      const billAmount = round2(total + vat - discount);
      const balance = round2(billAmount - num(amountPaid));
      return { total, vat, discount, billAmount, balance };
    }
    let total = 0, vat = 0, discount = 0;
    for (const line of rows) { const a = lineAmounts(line); total += a.amount; vat += a.vat; discount += a.discount; }
    total = round2(total); vat = round2(vat); discount = round2(discount);
    const billAmount = round2(total + vat);
    const balance = round2(billAmount - num(amountPaid));
    return { total, vat, discount, billAmount, balance };
  }, [rows, amountPaid, isManual, manualAmount, manualMarkup, manualDiscount]);

  function updateRow(index: number, patch: Partial<LineDraft>) {
    setRows((current) => current.map((row, rowIndex) => {
      if (rowIndex !== index) return row;
      const next = { ...repriceLine(row, patch, PRICING), autoFilled: (row.autoFilled ?? []).filter((field) => !(field in patch) && !(field === "rate" && ("mrp" in patch || "discount" in patch))) };
      const factor = packFactor(next.pack);
      if (!factor) return next;
      if ("totalUnits" in patch) { const typed = patch.totalUnits ?? ""; return typed === "" ? next : { ...next, qty: String(round2(num(typed) / factor)) }; }
      if ("qty" in patch || "pack" in patch) { return { ...next, totalUnits: String(Math.trunc(num(next.qty) * factor)) }; }
      return next;
    }));
  }

  function applyDefaults(index: number, name: string, batch: string) {
    lookupItemDefaults(name, batch).then((defaults) => {
      if (!defaults) return;
      setRows((current) => current.map((row, rowIndex) => rowIndex === index && row.itemName === name && row.batch === batch ? withDefaults(row, defaults) : row));
    }).catch(() => undefined);
  }
  // Item defaults fill the price only while the user has not entered one.
  function withDefaults(row: LineDraft, defaults: { defaultRate: number; defaultMrp: number; billDiscount: number; billVat: number }): LineDraft {
    const next = applyDefaultFields(row, { vat: defaults.billVat });
    const autoPriced = row.autoFilled?.includes("rate") || (num(row.rate) === 0 && num(row.mrp) === 0 && num(row.discount) === 0);
    if (!autoPriced) return next;
    const price = itemPrice(defaults.defaultMrp, defaults.defaultRate, defaults.billDiscount, PRICING);
    if (price.rate === "") return next;
    return { ...next, ...price, autoFilled: [...(next.autoFilled ?? []), "rate"] };
  }
  function addRow() { setLinesTouched(true); setRows((current) => [...current, { ...emptyLine }]); }
  function removeRow(index: number) { setLinesTouched(true); setRows((current) => current.length === 1 ? [{ ...emptyLine }] : current.filter((_, rowIndex) => rowIndex !== index)); }
  const [scanMsg, setScanMsg] = useState("");
  async function scanBarcode(code: string) {
    setScanMsg("");
    const lc = code.toLowerCase();
    const local = allItems.find((i) => i.barcode === code) ?? allItems.find((i) => i.name.toLowerCase() === lc);
    const name = local ? local.name : (await lookupByBarcode(code))?.name ?? null;
    if (!name) { setScanMsg(`Item not found for "${code}". Add it first.`); return; }
    const idx = rows.findIndex((r) => !r.itemName);
    if (idx >= 0) { pickItem(idx, name); } else { setRows((cur) => [...cur, { ...emptyLine }]); setTimeout(() => pickItem(rows.length, name), 50); }
  }
  function pickItem(index: number, rawName: string) {
    setLinesTouched(true);
    const byBarcode = rawName ? allItems.find((i) => i.barcode && i.barcode === rawName) : undefined;
    const name = byBarcode ? byBarcode.name : rawName;
    doSearch(name);
    const item = byBarcode ?? allItems.find((candidate) => candidate.name === name);
    const pack = item?.pack ?? "";
    const factor = packFactor(pack);
    const qty = rows[index]?.qty ?? "1";
    // A different catalogue item starts from its own price, not the previous one's.
    const changed = item && name !== rows[index]?.itemName;
    updateRow(index, { itemName: name, pack, totalUnits: factor ? String(Math.trunc(num(qty) * factor)) : "", ...(changed ? { mrp: "", rate: "", discount: "0" } : {}) });
    if (item) applyDefaults(index, name, rows[index]?.batch ?? "");
  }

  async function applyImport(result: BillImageResult) {
    const patch: Record<string, string> = {};
    if (result.billNumber) patch.billNumber = result.billNumber;
    if (result.billDate) patch.billDate = result.billDate;
    if (result.accountId) patch.accountId = result.accountId;
    else if (!bill && result.distributor) {
      patch.accountId = "";
    }
    if (!bill && result.lines.length > 0) patch.billType = "1";
    if (!result.accountId && result.client && String(form.values.billType ?? "1") === "2") {
      patch.client = result.client;
    }
    if (Object.keys(patch).length > 0) {
      form.setValues({ ...form.values, ...patch }, true);
    }
    if (result.lines.length > 0) {
      const byBarcode = new Map<string, (typeof items)[number]>();
      items.forEach((item) => {
        const digits = (item.barcode ?? "").replace(/\D/g, "");
        if (digits) byBarcode.set(digits, item);
      });
      const knownLc = new Set(items.map((item) => item.name.trim().toLowerCase()));

      // Auto-create unknown items
      const created: string[] = [];
      for (const line of result.lines) {
        const name = line.itemName.trim();
        if (!name) continue;
        const digits = /^\d{8,14}$/.test(name) ? name : "";
        if (digits && byBarcode.has(digits)) continue;
        if (knownLc.has(name.toLowerCase())) continue;
        const addPack = line.pack && PACK_RE.test(line.pack.trim()) ? line.pack.trim() : "1*1";
        const res = await quickAddItem({ name, pack: addPack });
        if (res.ok) { created.push(name); knownLc.add(name.toLowerCase()); }
      }

      const incoming: LineDraft[] = result.lines.filter((l) => l.itemName.trim()).map((line) => {
        const trimmed = line.itemName.trim();
        const digits = /^\d{8,14}$/.test(trimmed) ? trimmed : "";
        const barcodeItem = digits ? byBarcode.get(digits) : undefined;
        const rawPack = line.pack || barcodeItem?.pack || "1*1";
        const cleanPack = PACK_RE.test(rawPack.trim()) ? rawPack.trim() : "1*1";
        const draft: LineDraft = {
          itemName: barcodeItem ? barcodeItem.name : trimmed,
          pack: cleanPack,
          qty: line.qty && num(line.qty) > 0 ? line.qty : "1",
          totalUnits: "",
          batch: line.batch,
          mrp: line.mrp,
          expDate: line.expDate,
          rate: line.rate,
          discount: "0",
          vat: line.vat || "0",
          free: line.free || "0",
          hsnCode: line.hsnCode,
        };
        const priced = priceFromStored(draft, PRICING);
        const factor = packFactor(priced.pack);
        return factor ? { ...priced, totalUnits: String(Math.trunc(num(priced.qty) * factor)) } : priced;
      });
      const existingFilled = rows.filter((r) => r.itemName.trim());
      const merged = existingFilled.length > 0 ? [...existingFilled, ...incoming] : incoming;
      setRows(merged);
      setLinesTouched(false);
      if (created.length > 0) setScanMsg(`Auto-created ${created.length} new item${created.length > 1 ? "s" : ""}: ${created.join(", ")}`);
      const offset = merged.length - incoming.length;
      setTimeout(() => {
        incoming.forEach((line, i) => {
          if (knownLc.has(line.itemName.trim().toLowerCase())) applyDefaults(offset + i, line.itemName, line.batch);
        });
      }, 0);
    }
  }

  // Applies spoken bill header and line fields to the open form.
  function applyVoiceData(data: VoiceFormFillData): string {
    const patch: Record<string, string> = {};
    let distributorLabel = "";
    if (data.account) {
      const lower = data.account.toLowerCase();
      const match = localAccounts.find((a) => a.name.toLowerCase() === lower)
        ?? localAccounts.find((a) => a.name.toLowerCase().includes(lower) || lower.includes(a.name.toLowerCase()))
        ?? bestVoiceMatch(lower, localAccounts.map((a) => ({ value: a, text: a.name })), 0.62)?.value;
      if (match) { patch.accountId = match.id; distributorLabel = match.name; }
      else if ((data.invoiceType ?? String(form.values.billType ?? "1")) === "2") {
        patch.client = data.account;
        distributorLabel = data.account;
      }
    }
    if (data.client) patch.client = data.client;
    if (data.invoiceType && ["1", "2", "3"].includes(data.invoiceType)) patch.billType = data.invoiceType;
    if (data.invoiceNumber) patch.billNumber = data.invoiceNumber;
    if (data.date) patch.billDate = data.date;
    if (data.memo) patch.memo = data.memo;
    if (Object.keys(patch).length > 0) form.setValues({ ...form.values, ...patch }, true);

    const spoken = data.items ?? [];
    const headerFilled = [
      distributorLabel ? `distributor ${distributorLabel}` : "",
      data.client && data.client !== distributorLabel ? `supplier ${data.client}` : "",
      data.invoiceNumber ? `number ${data.invoiceNumber}` : "",
      data.date ? `date ${data.date}` : "",
    ].filter(Boolean);
    if (spoken.length === 0) {
      return headerFilled.length > 0
        ? `Filled ${headerFilled.join(", ")}.`
        : "Nothing recognized — say a distributor and item lines with field names.";
    }

    const byBarcode = new Map<string, (typeof items)[number]>();
    items.forEach((item) => {
      const digits = (item.barcode ?? "").replace(/\D/g, "");
      if (digits) byBarcode.set(digits, item);
    });
    const notFound: string[] = [];
    const matched: { item: VoiceLineItem; match: (typeof items)[number] }[] = [];
    for (const item of spoken) {
      const digits = /^\d{8,14}$/.test(item.name.trim()) ? item.name.trim() : "";
      const normalized = item.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const hit = (digits ? byBarcode.get(digits) : undefined)
        ?? allItems.find((i) => i.name.toLowerCase() === item.name.toLowerCase())
        ?? (normalized.length > 2 ? allItems.find((i) => i.name.toLowerCase().includes(normalized) || normalized.includes(i.name.toLowerCase())) : undefined)
        ?? bestVoiceMatch(item.name, allItems.map((i) => ({ value: i, text: i.name })), 0.68)?.value;
      if (hit) matched.push({ item, match: hit });
      else notFound.push(item.name);
    }

    if (matched.length === 0 && notFound.length > 0) {
      return (headerFilled.length > 0 ? `Filled ${headerFilled.join(", ")}. ` : "")
        + `Item${notFound.length > 1 ? "s" : ""} not found: ${notFound.join(", ")}. Check spelling or add the item first.`;
    }

    const newRows: LineDraft[] = matched.map(({ item, match }) => {
      const factor = packFactor(match.pack ?? "");
      const qty = item.qty ?? 1;
      const disc = item.discount != null ? Math.min(Math.max(item.discount, 0), 100) : 0;
      let rate = item.rate != null ? String(item.rate) : "";
      let listPrice: number | undefined;
      if (item.mrp != null && item.rate == null && disc > 0) {
        rate = String(round2(item.mrp * (1 - disc / 100)));
      } else if (item.rate != null && item.mrp == null && disc > 0) {
        listPrice = item.rate;
        rate = String(round2(item.rate * (1 - disc / 100)));
      }
      const draft: LineDraft = {
        ...emptyLine,
        itemName: match.name,
        pack: match.pack ?? "",
        qty: String(qty),
        totalUnits: factor ? String(Math.trunc(qty * factor)) : "",
        batch: item.batch ?? "",
        mrp: item.mrp != null ? String(item.mrp) : "",
        expDate: item.expiry ?? "",
        rate,
        discount: "0",
        vat: item.gst != null ? String(item.gst) : "0",
        free: item.free != null ? String(item.free) : "0",
        rateTyped: rate !== "",
        listPrice,
      };
      return priceFromStored(draft, PRICING);
    });
    if (newRows.length > 0) {
      setRows(newRows);
      setLinesTouched(false);
    }
    setTimeout(() => {
      newRows.forEach((row, index) => {
        if (row.itemName) applyDefaults(index, row.itemName, row.batch);
      });
    }, 0);

    const filled = [...headerFilled, newRows.length > 0 ? `${newRows.length} item${newRows.length > 1 ? "s" : ""}` : ""].filter(Boolean);
    const warning = notFound.length > 0 ? ` Not found: ${notFound.join(", ")}.` : "";
    return `Filled ${filled.join(", ")}.${warning}`;
  }

  const lineDupCounts = new Map<string, number>();
  rows.forEach((r) => { const k = [r.itemName.trim().toLowerCase(), r.batch.trim().toUpperCase(), r.pack.trim()].join("|"); if (r.itemName.trim()) lineDupCounts.set(k, (lineDupCounts.get(k) ?? 0) + 1); });
  const lineIssues = rows.map((l) => {
    const issues: string[] = [];
    if (!l.itemName.trim()) issues.push(`${labels.ITEM} is required.`);
    else { const k = [l.itemName.trim().toLowerCase(), l.batch.trim().toUpperCase(), l.pack.trim()].join("|"); if ((lineDupCounts.get(k) ?? 0) > 1) issues.push("Duplicate item+batch+pack — consider merging lines."); }
    if (num(l.qty) <= 0) issues.push("Qty must be greater than 0.");
    if (l.pack && !PACK_RE.test(l.pack.trim())) issues.push("Pack must be like 10*10 (numbers and * only).");
    if (num(l.rate) < 0) issues.push("Rate cannot be negative.");
    return issues;
  });
  const hasLineErrors = !isManual && lineIssues.some((i) => i.length > 0);

  const payload = JSON.stringify(isManual ? [] : rows.map((line) => ({ itemName: line.itemName, pack: line.pack, qty: num(line.qty), totalUnits: line.totalUnits === "" ? null : num(line.totalUnits), batch: line.batch, mrp: line.mrp === "" ? null : num(line.mrp), expDate: line.expDate === "" ? null : line.expDate, rate: num(line.rate), discount: 0 /* already reflected in rate */, vat: num(line.vat), free: line.free === "" ? 0 : num(line.free), hsnCode: line.hsnCode })));

  return (
    <>
    <AppForm form={form} className="space-y-5">
      {bill ? <input type="hidden" name="id" value={bill.id} /> : null}
      <input type="hidden" name="lines" value={payload} />
      <RequiredFieldsNote />
      {!bill ? (
        <VoiceFormFill<VoiceFormFillData>
          parse={parseFormVoice}
          onApply={applyVoiceData}
          guide="bills-voice-fill"
        />
      ) : null}
      <BillImageImport
        onApply={applyImport}
        disabled={Boolean(bill)}
      />
      {bill ? <p className="-mt-3 text-xs text-[var(--text-muted)]">Image import is available when creating a new bill.</p> : null}

      <div className="grid gap-4 sm:grid-cols-2" data-guide="bills-form-details">
        {isQuick ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">Quick bills are posted to the built-in <strong>QuickBill</strong> account, so no distributor needs to be created. Fill in the supplier details below.</div>
        ) : (
          <Field label="Distributor" htmlFor="accountId" error={fieldError(form, "accountId")} required>
            <SearchableSelect {...bind(form, "accountId")} placeholder="Search distributor..." options={localAccounts.map((a) => ({ value: a.id, label: a.name, detail: a.code }))} onAdd={(q) => { setAddAccountSearch(q); setAddAccountOpen(true); }} addLabel="Add distributor" onSearch={async (q) => { const r = await searchAccounts("distributor", q); return r.map((a) => ({ value: a.id, label: a.name, detail: a.code })); }} />
          </Field>
        )}

        <Field label="Bill number" htmlFor="billNumber" error={fieldError(form, "billNumber")} required>
          <Input {...bind(form, "billNumber")} placeholder="Distributor bill number" />
        </Field>

        <Field label="Bill type" htmlFor="billType" error={fieldError(form, "billType")} required>
          <Select {...bind(form, "billType")}>
            <option value="1">Regular bill</option>
            <option value="2">Quick bill (no distributor account)</option>
            <option value="3">Manual bill (enter amount only)</option>
          </Select>
        </Field>

        <Field label="Bill date" htmlFor="billDate" error={fieldError(form, "billDate")} required>
          <Input {...bind(form, "billDate")} type="date" />
        </Field>
      </div>

      {isQuick ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Quick supplier name" htmlFor="client" error={fieldError(form, "client")} required>
            <Input {...bind(form, "client")} placeholder="Name of the quick supplier" />
          </Field>
          <Field label="Quick supplier phone" htmlFor="clientPhone" error={fieldError(form, "clientPhone")}><Input {...bind(form, "clientPhone")} placeholder="Phone number" /></Field>
          <Field label="Quick supplier address" htmlFor="clientAddress" error={fieldError(form, "clientAddress")}><Input {...bind(form, "clientAddress")} placeholder="Optional" /></Field>
          <Field label="Quick supplier email" htmlFor="clientEmail" error={fieldError(form, "clientEmail")} hint="Must be a valid email if provided"><Input {...bind(form, "clientEmail")} type="email" placeholder="Optional" /></Field>
        </div>
      ) : null}

      {isManual ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Bill amount" htmlFor="amount" error={fieldError(form, "amount")} required hint="Must be greater than 0"><Input {...bind(form, "amount")} type="number" step="0.01" min="0" /></Field>
          <Field label={`${labels.MARKUP} % (e.g. GST)`} htmlFor="markup" error={fieldError(form, "markup")}><Input {...bind(form, "markup")} type="number" step="0.0001" min="0" /></Field>
          <Field label="Discount %" htmlFor="discountPct" error={fieldError(form, "discountPct")}><Input {...bind(form, "discountPct")} type="number" step="0.0001" min="0" max="100" /></Field>
        </div>
      ) : (
        <div className="space-y-3" data-guide="bills-line-items">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-[var(--text)]">Line items <span className="text-rose-600">*</span></p>
              {!isMobile && <p className="text-xs text-[var(--text-muted)]">Pack and units fill from item master (read-only). Line = (qty − free) × rate + GST. Disc% is the gap between MRP and rate.</p>}
            </div>
            <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] cursor-pointer select-none">
            <input type="checkbox" checked={myMedicinesOnly} onChange={(e) => setMyMedicinesOnly(e.target.checked)} className="accent-[var(--primary)]" />
            My medicines
            </label>
            <BarcodeScannerButton onScan={scanBarcode} />
            <button type="button" onClick={() => { setAddItemSearch(""); setAddItemOpen(true); }} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-teal)] hover:text-[var(--color-teal)]"><Plus size={14} />New {labels.ITEM}</button>
            {!isMobile && <button type="button" onClick={addRow} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-teal)] hover:text-[var(--color-teal)]"><Plus size={14} />Add line</button>}
            </div>
          </div>
          {scanMsg && <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">{scanMsg}</p>}
          <datalist id="bill-items">{visibleItems.map((item) => <option key={item.name} value={item.name} />)}</datalist>

          {isMobile ? (
          /* ── Mobile: card-per-line ── */
          <div className="space-y-3">
            {rows.map((row, index) => {
              const amounts = lineAmounts(row);
              const issues: string[] = [];
              if (linesTouched && !row.itemName.trim()) issues.push(`${labels.ITEM} is required.`);
              if (linesTouched && num(row.qty) <= 0) issues.push("Qty must be > 0.");
              return (
                <MobileLineCard key={index} index={index} amount={formatMoney(amounts.amount + amounts.vat)} onRemove={() => removeRow(index)} issues={issues}>
                  <MobileField label={labels.ITEM + " *"}>
                    <Input list="bill-items" value={row.itemName} onChange={(e) => pickItem(index, e.currentTarget.value)} onBlur={() => setLinesTouched(true)} placeholder={labels.ITEM} className="h-10 text-sm" />
                  </MobileField>
                  <MobileField label={labels.CODE}>
                    <Input value={row.batch} onChange={(e) => { const v = e.currentTarget.value.toUpperCase(); updateRow(index, { batch: v }); if (items.some((it) => it.name === row.itemName)) applyDefaults(index, row.itemName, v); }} placeholder={labels.CODE} className="h-10 text-sm" />
                  </MobileField>
                  <MobileRow>
                    <MobileField label="Qty *"><Input type="number" min="0" step="0.001" value={row.qty} onChange={(e) => updateRow(index, { qty: e.currentTarget.value })} onBlur={() => setLinesTouched(true)} className="h-10 text-sm text-right" /></MobileField>
                    <MobileField label="Rate"><Input type="number" min="0" step="0.01" value={row.rate} onChange={(e) => updateRow(index, { rate: e.currentTarget.value })} className="h-10 text-sm text-right" /></MobileField>
                  </MobileRow>
                  <MobileRow>
                    <MobileField label="Disc%"><Input type="number" min="0" step="0.01" value={row.discount} onChange={(e) => updateRow(index, { discount: e.currentTarget.value })} className="h-10 text-sm text-right" /></MobileField>
                    <MobileField label="GST%"><Input type="number" min="0" step="0.01" value={row.vat} onChange={(e) => updateRow(index, { vat: e.currentTarget.value })} className="h-10 text-sm text-right" /></MobileField>
                  </MobileRow>
                  <MobileRow>
                    <MobileField label="Free"><Input type="number" min="0" step="0.001" value={row.free} onChange={(e) => updateRow(index, { free: e.currentTarget.value })} className="h-10 text-sm text-right" /></MobileField>
                    <MobileField label="Expiry"><Input type="date" value={row.expDate} onChange={(e) => updateRow(index, { expDate: e.currentTarget.value })} className="h-10 text-sm" /></MobileField>
                  </MobileRow>
                  <MobileRow>
                    <MobileField label="MRP"><Input type="number" min="0" step="0.01" value={row.mrp} onChange={(e) => updateRow(index, { mrp: e.currentTarget.value })} className="h-10 text-sm text-right" placeholder="0" /></MobileField>
                    <MobileField label="Pack / Units"><MobileValue>{row.pack || "—"} · {row.totalUnits || "—"}</MobileValue></MobileField>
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
                  <th className="px-2 py-2 font-semibold min-w-[140px]">{labels.ITEM} *</th>
                  <th className="px-2 py-2 font-semibold w-[100px]">{labels.CODE}</th>
                  <th className="px-2 py-2 font-semibold text-right w-[150px]">Qty *</th>
                  <th className="px-2 py-2 font-semibold text-right w-[65px]">Pack</th>
                  <th className="px-2 py-2 font-semibold text-right w-[65px]">Units</th>
                  <th className="px-2 py-2 font-semibold w-[105px]">Expiry</th>
                  <th className="px-2 py-2 font-semibold text-right w-[150px]">MRP</th>
                  <th className="px-2 py-2 font-semibold text-right w-[150px]">Rate</th>
                  <th className="px-2 py-2 font-semibold text-right w-[150px]">Disc%</th>
                  <th className="px-2 py-2 font-semibold text-right w-[150px]">GST%</th>
                  <th className="px-2 py-2 font-semibold text-right w-[150px]">Free</th>
                  <th className="px-2 py-2 font-semibold text-right w-[90px]">Amount</th>
                  <th className="px-2 py-2 w-[32px]"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {rows.map((row, index) => {
                  const amounts = lineAmounts(row);
                  const issues = lineIssues[index] ?? [];
                  const hasItem = !!row.itemName.trim();
                  const badQty = num(row.qty) <= 0;
                  const badPack = !!row.pack && !PACK_RE.test(row.pack.trim());
                  const badRate = num(row.rate) < 0;
                  const errBorder = "ring-1 ring-rose-400";
                  return (
                    <React.Fragment key={index}>
                      <tr className={issues.length > 0 ? "bg-rose-50/50" : ""}>
                        <td className="px-2 py-1.5 text-center text-[var(--text-muted)] font-medium">{index + 1}</td>
                        <td className="px-1 py-1"><Input list="bill-items" value={row.itemName} onChange={(e) => pickItem(index, e.currentTarget.value)} onBlur={() => setLinesTouched(true)} placeholder={labels.ITEM} className={`h-8 px-2 text-xs ${!hasItem ? errBorder : ""}`} /></td>
                        <td className="px-1 py-1"><Input value={row.batch} onChange={(e) => { const v = e.currentTarget.value.toUpperCase(); updateRow(index, { batch: v }); if (items.some((it) => it.name === row.itemName)) applyDefaults(index, row.itemName, v); }} placeholder={labels.CODE} className="h-8 w-[100px] px-2 text-xs" /></td>
                        <td className="px-1 py-1"><Input type="number" min="0" step="0.001" value={row.qty} onChange={(e) => updateRow(index, { qty: e.currentTarget.value })} onBlur={() => setLinesTouched(true)} className={`h-8 w-[150px] px-2 text-xs text-right ${badQty ? errBorder : ""}`} /></td>
                        <td className="px-1 py-1">{badPack ? <Input value={row.pack} onChange={(e) => updateRow(index, { pack: e.currentTarget.value })} className={`h-8 w-[65px] px-2 text-xs text-right ${errBorder}`} /> : <span className="block px-1 py-1.5 text-right text-[var(--text-muted)]">{row.pack || "—"}</span>}</td>
                        <td className="px-2 py-1.5 text-right text-[var(--text-muted)]">{row.totalUnits || (packFactor(row.pack) ? String(Math.trunc(num(row.qty) * (packFactor(row.pack) ?? 0))) : "—")}</td>
                        <td className="px-1 py-1"><Input type="date" value={row.expDate} onChange={(e) => updateRow(index, { expDate: e.currentTarget.value })} className="h-8 px-2 text-xs" /></td>
                        <td className="px-1 py-1"><Input type="number" min="0" step="0.01" value={row.mrp} onChange={(e) => updateRow(index, { mrp: e.currentTarget.value })} className="h-8 w-[150px] px-2 text-xs text-right" placeholder="0" /></td>
                        <td className="px-1 py-1"><Input type="number" min="0" step="0.01" value={row.rate} onChange={(e) => updateRow(index, { rate: e.currentTarget.value })} className={`h-8 w-[150px] px-2 text-xs text-right ${badRate ? errBorder : ""}`} placeholder="0" /></td>
                        <td className="px-1 py-1"><Input type="number" min="0" step="0.01" value={row.discount} onChange={(e) => updateRow(index, { discount: e.currentTarget.value })} className="h-8 w-[150px] px-2 text-xs text-right" /></td>
                        <td className="px-1 py-1"><Input type="number" min="0" step="0.01" value={row.vat} onChange={(e) => updateRow(index, { vat: e.currentTarget.value })} className="h-8 w-[150px] px-2 text-xs text-right" /></td>
                        <td className="px-1 py-1"><Input type="number" min="0" step="0.001" value={row.free} onChange={(e) => updateRow(index, { free: e.currentTarget.value })} className="h-8 w-[150px] px-2 text-xs text-right" /></td>
                        <td className="px-2 py-1.5 text-right font-medium text-[var(--text)]">{formatMoney(amounts.amount + amounts.vat)}</td>
                        <td className="px-1 py-1"><button type="button" onClick={() => removeRow(index)} className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600" aria-label="Remove line"><Trash2 size={13} /></button></td>
                      </tr>
                      {issues.length > 0 ? (
                        <tr><td></td><td colSpan={13} className="px-2 pb-1.5"><div className="flex flex-wrap gap-1.5">{issues.map((issue) => <span key={issue} className="inline-flex items-center rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700">{issue}</span>)}</div></td></tr>
                      ) : null}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      <Field label="Amount paid now" htmlFor="amountPaid" error={fieldError(form, "amountPaid")} hint="0 or more" data-guide="bills-totals-save"><Input {...bind(form, "amountPaid")} type="number" step="0.01" min="0" /></Field>
      <Field label="Payment method" htmlFor="payMethod" error={fieldError(form, "payMethod")}>
        <Select {...bind(form, "payMethod")}>
          {tenderMethods.map((value) => <option key={value} value={value}>{paymentMethodLabel[value]}</option>)}
        </Select>
      </Field>
      <Field label="Memo" htmlFor="memo" error={fieldError(form, "memo")}><Textarea {...bind(form, "memo")} placeholder="Optional notes for this bill" /></Field>

      <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm">
        <div className="flex justify-between"><span className="text-[var(--text-muted)]">Subtotal</span><span className="font-medium">{formatMoney(totals.total)}</span></div>
        {shopStateCode && accountStateCodes?.[accountId] && shopStateCode !== accountStateCodes[accountId] ? (
          <div className="flex justify-between"><span className="text-[var(--text-muted)]">IGST</span><span className="font-medium">{formatMoney(totals.vat)}</span></div>
        ) : shopStateCode && accountStateCodes?.[accountId] ? (<>
          <div className="flex justify-between"><span className="text-[var(--text-muted)]">CGST</span><span className="font-medium">{formatMoney(round2(totals.vat / 2))}</span></div>
          <div className="flex justify-between"><span className="text-[var(--text-muted)]">SGST</span><span className="font-medium">{formatMoney(round2(totals.vat / 2))}</span></div>
        </>) : (
          <div className="flex justify-between"><span className="text-[var(--text-muted)]">GST</span><span className="font-medium">{formatMoney(totals.vat)}</span></div>
        )}
        <div className="flex justify-between"><span className="text-[var(--text-muted)]">{isManual ? "Discount" : "Discount (included in rate)"}</span><span className="font-medium">{isManual ? "-" : ""}{formatMoney(totals.discount)}</span></div>
        <div className="mt-2 flex justify-between border-t border-[var(--border)] pt-2 text-[var(--text)]"><span className="font-semibold">Bill amount</span><span className="font-semibold">{formatMoney(totals.billAmount)}</span></div>
        <div className="flex justify-between"><span className="text-[var(--text-muted)]">Balance due</span><span className={totals.balance > 0 ? "font-semibold text-amber-700" : "font-medium"}>{formatMoney(totals.balance)}</span></div>
        <p className="mt-2 text-xs text-[var(--text-muted)]">{isManual ? "Manual bill: enter the final amount (no item lines / no stock change)." : "Line math: (qty - free) x rate + GST; rate is after discount. Totals round to 2 decimals."} Free quantity is deducted before the line amount is calculated.</p>
        {bill ? <p className="mt-1 text-xs text-[var(--text-muted)]">Editing adds a new payment; older receipts are kept.</p> : null}
      </div>

      <FormError state={state} />
      {linesTouched && hasLineErrors ? <p className="text-xs font-medium text-rose-700">Fix line errors: each line needs an item and qty &gt; 0; pack must be like 10*10 (numbers and * only).</p> : null}

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={form.isSubmitting || !form.isValid || hasLineErrors}>
          <Save size={16} /> {form.isSubmitting ? "Saving..." : bill ? "Save changes" : "Save bill"}
        </Button>
        {bill ? <Link href="/bills" className={buttonClasses("outline")}><X size={16} />Cancel</Link> : null}
      </div>

      <p className="text-xs text-[var(--text-muted)]">Pack and units fill from item master (read-only). Units = qty × pack. Free qty is deducted before the line amount.</p>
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

    <QuickAddModal
      open={addItemOpen}
      onClose={() => setAddItemOpen(false)}
      title="Quick add item"
      fields={[
        { name: "name", label: "Item name", required: true, placeholder: "Medicine / product name", defaultValue: addItemSearch },
        { name: "pack", label: "Pack", placeholder: "e.g. 10*10 (optional)" },
      ]}
      onSave={async (vals) => {
        const res = await quickAddItem({ name: vals.name, pack: vals.pack });
        if (!res.ok) return res.message;
        return null;
      }}
    />
    </>
  );
}
