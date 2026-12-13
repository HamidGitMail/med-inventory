"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { submitFormAction } from "@/lib/form-action";
import { Plus, Save, Trash2, X } from "lucide-react";

import { Button, buttonClasses } from "@/components/ui/button";
import {
  Field,
  Input,
  Select,
  Textarea,
} from "@/components/ui/form-controls";
import { formatMoney } from "@/lib/utils";

import { lookupItemDefaults } from "../items/actions";

import { saveInvoice, type FormState } from "./actions";

type DefaultField = "rate" | "mrp" | "discount" | "vat";

function applyDefaultFields(
  row: LineDraft,
  values: Partial<Record<DefaultField, number>>
): LineDraft {
  const autoFilled = new Set(row.autoFilled ?? []);
  const next: LineDraft = { ...row };
  const filled = new Set<DefaultField>();
  (Object.keys(values) as DefaultField[]).forEach((field) => {
    const current = row[field];
    const blank = current === "" || Number(current) === 0;
    if (!blank && !autoFilled.has(field)) return;
    const value = values[field] ?? 0;
    if (value > 0) {
      next[field] = String(value);
      filled.add(field);
    } else if (autoFilled.has(field)) {
      next[field] = "";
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

export type StockBatch = { batch: string; qty: number; expDate: string };

function todayIso() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function isExpired(expDate: string) {
  return expDate !== "" && expDate < todayIso();
}

function defaultBatch(list: StockBatch[]) {
  const earliest = [...list].sort((a, b) =>
    (a.expDate || "9999-12-31").localeCompare(b.expDate || "9999-12-31")
  );
  return (earliest.find((stock) => !isExpired(stock.expDate)) ?? earliest[0])?.batch ?? "";
}

const emptyLine: LineDraft = {
  itemName: "",
  pack: "",
  qty: "1",
  totalUnits: "",
  batch: "",
  mrp: "",
  expDate: "",
  rate: "",
  discount: "0",
  vat: "0",
  free: "",
  hsnCode: "",
};

const round2 = (value: number) => Math.round(value * 100) / 100;
const num = (value: string) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

function lineAmounts(line: LineDraft) {
  const amount = round2(num(line.qty) * num(line.rate));
  const vat = round2((amount * num(line.vat)) / 100);
  const discount = round2(((amount + vat) * num(line.discount)) / 100);
  return { amount, vat, discount };
}

export function InvoiceForm({
  invoice,
  lines,
  accounts,
  items,
  restrictions,
  quickPhone,
  quickAddress,
  quickEmail,
  batches,
  allowExpiredSale,
}: {
  invoice: InvoiceDefaults;
  lines: LineDraft[];
  accounts: { id: string; name: string; code: string; isCustomer: boolean }[];
  items: { name: string; pack: string | null }[];
  restrictions: Record<string, string[]>;
  quickPhone: string;
  quickAddress: string;
  quickEmail: string;
  batches: Record<string, StockBatch[]>;
  allowExpiredSale: boolean;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    saveInvoice,
    { status: "idle" }
  );

  const [rows, setRows] = useState<LineDraft[]>(
    lines.length > 0 ? lines : [{ ...emptyLine }]
  );
  const [amountPaid, setAmountPaid] = useState("0");
  const [type, setType] = useState(String(invoice?.invoiceType ?? 1));
  const [accountId, setAccountId] = useState(invoice?.accountId ?? "");
  const [manualAmount, setManualAmount] = useState(
    invoice?.amount ? String(invoice.amount) : ""
  );
  const [manualMarkup, setManualMarkup] = useState(
    invoice?.markup ? String(Math.round(invoice.markup * 100) / 100) : "0"
  );
  const [manualDiscount, setManualDiscount] = useState(
    invoice?.discountPct ? String(Math.round(invoice.discountPct * 100) / 100) : "0"
  );
  const isQuick = type === "2";
  const isManual = type === "3";
  const allowedItems = accountId ? restrictions[accountId] : undefined;
  const visibleItems =
    allowedItems && allowedItems.length > 0
      ? items.filter((item) => allowedItems.includes(item.name))
      : items;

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
      current.map((row, rowIndex) =>
        rowIndex === index
          ? {
              ...row,
              ...patch,
              autoFilled: (row.autoFilled ?? []).filter((field) => !(field in patch)),
            }
          : row
      )
    );
  }

  function applyDefaults(index: number, name: string, batch: string) {
    lookupItemDefaults(name, batch)
      .then((defaults) => {
        if (!defaults) return;
        setRows((current) =>
          current.map((row, rowIndex) =>
            rowIndex === index && row.itemName === name
              ? applyDefaultFields(row, {
                  discount: defaults.invoiceDiscount,
                  vat: defaults.invoiceMarkup,
                })
              : row
          )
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

  function pickItem(index: number, name: string) {
    const item = items.find((candidate) => candidate.name === name);
    const batch = defaultBatch(batches[name] ?? []);
    updateRow(index, {
      itemName: name,
      batch,
      ...(item?.pack && !rows[index]?.pack ? { pack: item.pack } : {}),
    });
    if (item) applyDefaults(index, name, batch);
  }

  function pickBatch(index: number, name: string, batch: string) {
    updateRow(index, { batch });
    applyDefaults(index, name, batch);
  }

  function batchChoices(line: LineDraft) {
    const choices = (batches[line.itemName] ?? []).map((stock) => ({
      value: stock.batch,
      label: `${stock.batch || "No batch"} · ${stock.qty} left${stock.expDate ? ` · exp ${stock.expDate}` : ""}${isExpired(stock.expDate) ? " (expired)" : ""}`,
      disabled: isExpired(stock.expDate) && !allowExpiredSale,
    }));
    if (line.batch && !choices.some((choice) => choice.value === line.batch)) {
      choices.unshift({ value: line.batch, label: `${line.batch} · not in stock`, disabled: true });
    }
    return choices.length > 0
      ? choices
      : [{ value: "", label: line.itemName ? "No stock" : "Choose an item", disabled: true }];
  }

  const payload = JSON.stringify(
    isManual
      ? []
      : rows.map((line) => ({
      itemName: line.itemName,
      pack: line.pack,
      qty: num(line.qty),
      totalUnits: line.totalUnits === "" ? null : num(line.totalUnits),
      batch: line.batch,
      mrp: line.mrp === "" ? null : num(line.mrp),
      expDate: line.expDate === "" ? null : line.expDate,
      rate: num(line.rate),
      discount: num(line.discount),
      vat: num(line.vat),
      free: line.free === "" ? null : num(line.free),
      hsnCode: line.hsnCode,
    }))
  );

  return (
    <form onSubmit={submitFormAction(formAction)} className="space-y-5">
      {invoice ? <input type="hidden" name="id" value={invoice.id} /> : null}
      <input type="hidden" name="lines" value={payload} />

      <div className="grid gap-4 sm:grid-cols-2">
        {isQuick ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Quick invoices are posted to the built-in <strong>QuickInvoice</strong> account,
            so no customer needs to be created. Fill in the customer details below.
          </div>
        ) : (
          <Field label="Billed to" htmlFor="accountId" error={state.errors?.accountId}>
            <Select
              id="accountId"
              name="accountId"
              value={accountId}
              onChange={(event) => setAccountId(event.currentTarget.value)}
              required
            >
              <option value="">Choose an account…</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} ({account.code})
                </option>
              ))}
            </Select>
          </Field>
        )}

        <Field label="Type" htmlFor="invoiceType" error={state.errors?.invoiceType}>
          <Select
            id="invoiceType"
            name="invoiceType"
            value={type}
            onChange={(event) => setType(event.target.value)}
          >
            <option value="1">Invoice</option>
            <option value="2">Quick</option>
            <option value="3">Manual</option>
            <option value="4">Expense</option>
          </Select>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Invoice date"
          htmlFor="invoiceDate"
          error={state.errors?.invoiceDate}
        >
          <Input
            id="invoiceDate"
            name="invoiceDate"
            type="date"
            defaultValue={invoice?.invoiceDate ?? new Date().toISOString().slice(0, 10)}
            required
          />
        </Field>

        <Field label="Client / patient" htmlFor="client" error={state.errors?.client}>
          <Input
            id="client"
            name="client"
            defaultValue={invoice?.client ?? ""}
            placeholder={
              type === "2" ? "Quick invoice customer name" : "Optional name"
            }
          />
        </Field>
        {type === "2" ? (
          <>
            <Field label="Quick customer phone" htmlFor="clientPhone" error={state.errors?.clientPhone}>
              <Input id="clientPhone" name="clientPhone" defaultValue={quickPhone} placeholder="Phone number" />
            </Field>
            <Field label="Quick customer address" htmlFor="clientAddress" error={state.errors?.clientAddress}>
              <Input id="clientAddress" name="clientAddress" defaultValue={quickAddress} placeholder="Optional" />
            </Field>
            <Field label="Quick customer email" htmlFor="clientEmail" error={state.errors?.clientEmail}>
              <Input id="clientEmail" name="clientEmail" type="email" defaultValue={quickEmail} placeholder="Optional" />
            </Field>
          </>
        ) : null}
      </div>

      {isManual ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Amount" htmlFor="amount" error={state.errors?.amount}>
            <Input
              id="amount"
              name="amount"
              type="number"
              step="0.01"
              min="0"
              value={manualAmount}
              onChange={(event) => setManualAmount(event.currentTarget.value)}
              placeholder="0.00"
            />
          </Field>
          <Field label="Markup %" htmlFor="markup" error={state.errors?.markup}>
            <Input
              id="markup"
              name="markup"
              type="number"
              step="0.01"
              min="0"
              value={manualMarkup}
              onChange={(event) => setManualMarkup(event.currentTarget.value)}
            />
          </Field>
          <Field label="Discount %" htmlFor="discountPct" error={state.errors?.discountPct}>
            <Input
              id="discountPct"
              name="discountPct"
              type="number"
              step="0.01"
              min="0"
              max="100"
              value={manualDiscount}
              onChange={(event) => setManualDiscount(event.currentTarget.value)}
            />
          </Field>
          <p className="text-xs text-slate-500 sm:col-span-3">
            Manual invoices carry an amount, a markup percentage and a discount percentage
            instead of item lines.
          </p>
        </div>
      ) : null}

      {!isManual ? (
      <>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] uppercase tracking-wider text-slate-500">
              <th className="px-2 py-2 font-semibold">Item</th>
              <th className="px-2 py-2 font-semibold">Pack</th>
              <th className="px-2 py-2 font-semibold">Batch</th>
              <th className="px-2 py-2 font-semibold">Qty</th>
              <th className="px-2 py-2 font-semibold">Rate</th>
              <th className="px-2 py-2 font-semibold">Disc %</th>
              <th className="px-2 py-2 font-semibold">GST %</th>
              <th className="px-2 py-2 text-right font-semibold">Amount</th>
              <th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((line, index) => {
              const amounts = lineAmounts(line);
              return (
                <tr key={index} className="align-top">
                  <td className="px-2 py-2">
                    <Input
                      list="invoice-items"
                      value={line.itemName}
                      onChange={(event) =>
                        pickItem(index, event.currentTarget.value)
                      }
                      placeholder="Item name"
                      className="min-w-40"
                      aria-label={`Item name, line ${index + 1}`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      value={line.pack}
                      onChange={(event) =>
                        updateRow(index, { pack: event.currentTarget.value })
                      }
                      placeholder="1*10"
                      className="w-24"
                      aria-label={`Pack, line ${index + 1}`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Select
                      value={line.batch}
                      onChange={(event) =>
                        pickBatch(index, line.itemName, event.currentTarget.value)
                      }
                      disabled={!line.itemName}
                      className="w-44"
                      aria-label={`Batch, line ${index + 1}`}
                    >
                      {batchChoices(line).map((choice) => (
                        <option key={choice.value} value={choice.value} disabled={choice.disabled}>
                          {choice.label}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      step="0.001"
                      min="0"
                      value={line.qty}
                      onChange={(event) =>
                        updateRow(index, { qty: event.currentTarget.value })
                      }
                      className="w-24"
                      aria-label={`Quantity, line ${index + 1}`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={line.rate}
                      onChange={(event) =>
                        updateRow(index, { rate: event.currentTarget.value })
                      }
                      className="w-28"
                      aria-label={`Rate, line ${index + 1}`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={line.discount}
                      onChange={(event) =>
                        updateRow(index, { discount: event.currentTarget.value })
                      }
                      className="w-20"
                      aria-label={`Discount percent, line ${index + 1}`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={line.vat}
                      onChange={(event) =>
                        updateRow(index, { vat: event.currentTarget.value })
                      }
                      className="w-20"
                      aria-label={`GST percent, line ${index + 1}`}
                    />
                  </td>
                  <td className="px-2 py-2 text-right font-medium text-slate-700">
                    {formatMoney(amounts.amount)}
                  </td>
                  <td className="px-2 py-2">
                    <button
                      type="button"
                      onClick={() => removeRow(index)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label={`Remove line ${index + 1}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <datalist id="invoice-items">
        {visibleItems.map((item) => (
          <option key={item.name} value={item.name} />
        ))}
      </datalist>

      <button
        type="button"
        onClick={addRow}
        className={buttonClasses("outline")}
      >
        <Plus size={16} />
        Add line
      </button>
      </>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-4">
          <Field label="Amount received now" htmlFor="amountPaid">
            <Input
              id="amountPaid"
              name="amountPaid"
              type="number"
              step="0.01"
              min="0"
              value={amountPaid}
              onChange={(event) => setAmountPaid(event.currentTarget.value)}
            />
          </Field>
          <Field label="Receipt no." htmlFor="receiptNo">
            <Input id="receiptNo" name="receiptNo" placeholder="If money received" />
          </Field>
          <Field label="Memo" htmlFor="memo" error={state.errors?.memo}>
            <Textarea
              id="memo"
              name="memo"
              defaultValue={invoice?.memo ?? ""}
              placeholder="Optional notes for this invoice"
            />
          </Field>
        </div>

        <div className="h-fit rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
          <dl className="space-y-2">
            <div className="flex justify-between">
              <dt className="text-slate-500">Total</dt>
              <dd className="font-medium text-slate-900">
                {formatMoney(totals.total)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">GST</dt>
              <dd className="font-medium text-slate-900">
                {formatMoney(totals.vat)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Discount</dt>
              <dd className="font-medium text-slate-900">
                − {formatMoney(totals.discount)}
              </dd>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2">
              <dt className="font-semibold text-slate-700">Invoice amount</dt>
              <dd className="font-semibold text-slate-900">
                {formatMoney(totals.invoiceAmount)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Balance</dt>
              <dd
                className={
                  totals.balance > 0
                    ? "font-semibold text-amber-700"
                    : "font-semibold text-emerald-700"
                }
              >
                {formatMoney(totals.balance)}
              </dd>
            </div>
          </dl>
          {type === "4" ? (
            <p className="mt-3 text-xs text-slate-500">
              Expenses are saved as paid with a zero balance.
            </p>
          ) : null}
        </div>
      </div>

      {state.errors?.lines?.length ? (
        <ul role="alert" className="space-y-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
          {state.errors.lines.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      ) : null}
      {state.message ? (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700"
        >
          {state.message}
        </p>
      ) : null}

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          <Save size={16} />
          {pending ? "Saving…" : invoice ? "Save changes" : "Save invoice"}
        </Button>
        {invoice ? (
          <Link href="/invoices" className={buttonClasses("outline")}>
            <X size={16} />
            Cancel
          </Link>
        ) : null}
      </div>

      <p className="text-xs text-slate-400">
        Batch defaults to the earliest expiry that is still sellable. MRP, expiry
        and free quantity are stored but not shown in this compact grid.
      </p>
    </form>
  );
}


