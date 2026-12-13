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

import { saveBill, type FormState } from "./actions";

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

type BillDefaults = {
  id: string;
  accountId: string;
  billNumber: string;
  billType: number;
  billDate: string;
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
  free: "0",
  hsnCode: "",
};

const round2 = (value: number) => Math.round(value * 100) / 100;
const num = (value: string) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

function lineAmounts(line: LineDraft) {
  const billableQty = Math.max(num(line.qty) - num(line.free), 0);
  const amount = round2(billableQty * num(line.rate));
  const vat = round2((amount * num(line.vat)) / 100);
  const discount = round2(((amount + vat) * num(line.discount)) / 100);
  return { amount, vat, discount };
}

function packFactor(pack: string) {
  const match = /^\s*(\d+)\s*\*\s*(\d+)\s*$/.exec(pack);
  return match ? Number(match[1]) * Number(match[2]) : null;
}

export function BillForm({
  bill,
  lines,
  accounts,
  items,
  restrictions,
  quickPhone,
  quickAddress,
  quickEmail,
  nextNumber,
}: {
  bill: BillDefaults;
  lines: LineDraft[];
  accounts: { id: string; name: string; code: string }[];
  items: { name: string; pack: string | null }[];
  restrictions: Record<string, string[]>;
  quickPhone: string;
  quickAddress: string;
  quickEmail: string;
  nextNumber: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    saveBill,
    { status: "idle" }
  );

  const [rows, setRows] = useState<LineDraft[]>(
    lines.length > 0 ? lines : [{ ...emptyLine }]
  );
  const [amountPaid, setAmountPaid] = useState("0");
  const [type, setType] = useState(String(bill?.billType ?? 1));
  const [accountId, setAccountId] = useState(bill?.accountId ?? "");
  const [manualAmount, setManualAmount] = useState(
    bill?.amount ? String(bill.amount) : ""
  );
  const [manualMarkup, setManualMarkup] = useState(
    bill?.markup ? String(Math.round(bill.markup * 100) / 100) : "0"
  );
  const [manualDiscount, setManualDiscount] = useState(
    bill?.discountPct ? String(Math.round(bill.discountPct * 100) / 100) : "0"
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
      const billAmount = round2(total + vat - discount);
      const balance = round2(billAmount - num(amountPaid));
      return { total, vat, discount, billAmount, balance };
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
    const billAmount = round2(total + vat - discount);
    const balance = round2(billAmount - num(amountPaid));
    return { total, vat, discount, billAmount, balance };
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
        if ("totalUnits" in patch) {
          const typed = patch.totalUnits ?? "";
          return typed === "" ? next : { ...next, qty: String(round2(num(typed) / factor)) };
        }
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
          current.map((row, rowIndex) =>
            rowIndex === index && row.itemName === name && row.batch === batch
              ? applyDefaultFields(row, {
                  rate: defaults.defaultRate,
                  mrp: defaults.defaultMrp,
                  discount: defaults.billDiscount,
                  vat: defaults.billVat,
                })
              : row
          )
        );
      })
      .catch(() => undefined);
  }

  function setBatch(index: number, batch: string) {
    updateRow(index, { batch });
    const name = rows[index]?.itemName ?? "";
    if (items.some((item) => item.name === name)) applyDefaults(index, name, batch);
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
    updateRow(index, {
      itemName: name,
      ...(item?.pack && !rows[index]?.pack ? { pack: item.pack } : {}),
    });
    if (item) applyDefaults(index, name, rows[index]?.batch ?? "");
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
      free: line.free === "" ? 0 : num(line.free),
      hsnCode: line.hsnCode,
    }))
  );

  return (
    <form onSubmit={submitFormAction(formAction)} className="space-y-5">
      {bill ? <input type="hidden" name="id" value={bill.id} /> : null}
      <input type="hidden" name="lines" value={payload} />

      <div className="grid gap-4 sm:grid-cols-2">
        {isQuick ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Quick bills are posted to the built-in <strong>QuickBill</strong> account,
            so no distributor needs to be created. Fill in the supplier details below.
          </div>
        ) : (
          <Field
            label="Distributor"
            htmlFor="accountId"
            error={state.errors?.accountId}
          >
            <Select
              id="accountId"
              name="accountId"
              value={accountId}
              onChange={(event) => setAccountId(event.currentTarget.value)}
              required
            >
              <option value="">Choose a distributor...</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} ({account.code})
                </option>
              ))}
            </Select>
          </Field>
        )}

        <Field
          label="Bill number"
          htmlFor="billNumber"
          error={state.errors?.billNumber}
        >
          <Input
            id="billNumber"
            name="billNumber"
            defaultValue={bill?.billNumber ?? nextNumber}
            placeholder="Distributor bill number"
            required
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type" htmlFor="billType" error={state.errors?.billType}>
          <Select
            id="billType"
            name="billType"
            value={type}
            onChange={(event) => setType(event.target.value)}
          >
            <option value="1">Bill</option>
            <option value="2">Quick</option>
            <option value="3">Manual</option>
          </Select>
        </Field>

        <Field
          label="Bill date"
          htmlFor="billDate"
          error={state.errors?.billDate}
        >
          <Input
            id="billDate"
            name="billDate"
            type="date"
            defaultValue={bill?.billDate ?? new Date().toISOString().slice(0, 10)}
            required
          />
        </Field>
      </div>

      <Field
        label={type === "2" ? "Quick supplier name" : "Supplier reference"}
        htmlFor="client"
        error={state.errors?.client}
      >
        <Input
          id="client"
          name="client"
          defaultValue={bill?.client ?? ""}
          placeholder={
            type === "2" ? "Name shown for this quick bill" : "Optional reference"
          }
        />
      </Field>

      {type === "2" ? (
        <>
          <Field label="Quick supplier phone" htmlFor="clientPhone" error={state.errors?.clientPhone}>
            <Input id="clientPhone" name="clientPhone" defaultValue={quickPhone} placeholder="Phone number" />
          </Field>
          <Field label="Quick supplier address" htmlFor="clientAddress" error={state.errors?.clientAddress}>
            <Input id="clientAddress" name="clientAddress" defaultValue={quickAddress} placeholder="Optional" />
          </Field>
          <Field label="Quick supplier email" htmlFor="clientEmail" error={state.errors?.clientEmail}>
            <Input id="clientEmail" name="clientEmail" type="email" defaultValue={quickEmail} placeholder="Optional" />
          </Field>
        </>
      ) : null}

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
            Manual bills carry an amount, a markup percentage and a discount percentage
            instead of item lines.
          </p>
        </div>
      ) : null}

      {!isManual ? (
      <>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[1320px] text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] uppercase tracking-wider text-slate-500">
              <th className="px-2 py-2 font-semibold">Item</th>
              <th className="px-2 py-2 font-semibold">Pack</th>
              <th className="px-2 py-2 font-semibold">Batch</th>
              <th className="px-2 py-2 font-semibold">Expiry</th>
              <th className="px-2 py-2 font-semibold">Qty</th>
              <th className="px-2 py-2 font-semibold">Free</th>
              <th className="px-2 py-2 font-semibold">Units</th>
              <th className="px-2 py-2 font-semibold">MRP</th>
              <th className="px-2 py-2 font-semibold">Rate</th>
              <th className="px-2 py-2 font-semibold">Disc %</th>
              <th className="px-2 py-2 font-semibold">GST %</th>
              <th className="px-2 py-2 font-semibold">HSN</th>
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
                      list="bill-items"
                      value={line.itemName}
                      onChange={(event) => pickItem(index, event.currentTarget.value)} onInput={(event) => pickItem(index, event.currentTarget.value)}
                      placeholder="Item name"
                      className="min-w-40"
                      aria-label={`Item name, line ${index + 1}`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      value={line.pack}
                      onChange={(event) => updateRow(index, { pack: event.currentTarget.value })} onInput={(event) => updateRow(index, { pack: event.currentTarget.value })}
                      placeholder="1*10"
                      className="w-20"
                      aria-label={`Pack, line ${index + 1}`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      value={line.batch}
                      onChange={(event) => setBatch(index, event.currentTarget.value.toUpperCase())} onInput={(event) => setBatch(index, event.currentTarget.value.toUpperCase())}
                      placeholder="Batch"
                      className="w-24"
                      aria-label={`Batch, line ${index + 1}`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="date"
                      value={line.expDate}
                      onChange={(event) => updateRow(index, { expDate: event.currentTarget.value })} onInput={(event) => updateRow(index, { expDate: event.currentTarget.value })}
                      className="w-32"
                      aria-label={`Expiry date, line ${index + 1}`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      step="0.001"
                      min="0"
                      value={line.qty}
                      onChange={(event) => updateRow(index, { qty: event.currentTarget.value })} onInput={(event) => updateRow(index, { qty: event.currentTarget.value })}
                      className="w-20"
                      aria-label={`Quantity, line ${index + 1}`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      step="1"
                      min="0"
                      value={line.free}
                      onChange={(event) => updateRow(index, { free: event.currentTarget.value })} onInput={(event) => updateRow(index, { free: event.currentTarget.value })}
                      className="w-16"
                      aria-label={`Free quantity, line ${index + 1}`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      step="1"
                      min="0"
                      value={line.totalUnits}
                      onChange={(event) => updateRow(index, { totalUnits: event.currentTarget.value })} onInput={(event) => updateRow(index, { totalUnits: event.currentTarget.value })}
                      className="w-20"
                      aria-label={`Units, line ${index + 1}`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={line.mrp}
                      onChange={(event) => updateRow(index, { mrp: event.currentTarget.value })} onInput={(event) => updateRow(index, { mrp: event.currentTarget.value })}
                      className="w-24"
                      aria-label={`MRP, line ${index + 1}`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={line.rate}
                      onChange={(event) => updateRow(index, { rate: event.currentTarget.value })} onInput={(event) => updateRow(index, { rate: event.currentTarget.value })}
                      className="w-24"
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
                      onChange={(event) => updateRow(index, { discount: event.currentTarget.value })} onInput={(event) => updateRow(index, { discount: event.currentTarget.value })}
                      className="w-16"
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
                      onChange={(event) => updateRow(index, { vat: event.currentTarget.value })} onInput={(event) => updateRow(index, { vat: event.currentTarget.value })}
                      className="w-16"
                      aria-label={`GST percent, line ${index + 1}`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      value={line.hsnCode}
                      onChange={(event) => updateRow(index, { hsnCode: event.currentTarget.value })} onInput={(event) => updateRow(index, { hsnCode: event.currentTarget.value })}
                      placeholder="HSN"
                      className="w-20"
                      aria-label={`HSN code, line ${index + 1}`}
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

      <datalist id="bill-items">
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
          <Field label="Amount paid now" htmlFor="amountPaid">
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
            <Input id="receiptNo" name="receiptNo" placeholder="If money paid" />
          </Field>
          <Field label="Memo" htmlFor="memo" error={state.errors?.memo}>
            <Textarea
              id="memo"
              name="memo"
              defaultValue={bill?.memo ?? ""}
              placeholder="Optional notes for this bill"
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
                - {formatMoney(totals.discount)}
              </dd>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2">
              <dt className="font-semibold text-slate-700">Bill amount</dt>
              <dd className="font-semibold text-slate-900">
                {formatMoney(totals.billAmount)}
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
          <p className="mt-3 text-xs text-slate-500">
            Free quantity is deducted before the line amount is calculated.
          </p>
          {bill ? (
            <p className="mt-1 text-xs text-slate-500">
              Editing adds a new payment; older receipts are kept.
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
          {pending ? "Saving..." : bill ? "Save changes" : "Save bill"}
        </Button>
        {bill ? (
          <Link href="/bills" className={buttonClasses("outline")}>
            <X size={16} />
            Cancel
          </Link>
        ) : null}
      </div>

      <p className="text-xs text-slate-400">Batch, expiry, units, MRP and HSN are captured and saved with each line; batch/units drive stock.</p>
    </form>
  );
}



