"use client";

import { useActionState, useEffect, useMemo } from "react";
import { Save } from "lucide-react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote, Select } from "@/components/ui/form-controls";
import { AppForm, bind, fieldError, FormError, useServerForm } from "@/components/ui/app-form";
import { useLabels } from"@/components/labels-context";
import { reconcileStock, type FormState } from "./actions";

function packFactor(pack: string | null | undefined) {
  const match = /^\s*(\d+(?:\.\d+)?)\s*[*xX]\s*(\d+(?:\.\d+)?)\s*$/.exec(pack ?? "");
  return match ? Number(match[1]) * Number(match[2]) : null;
}

const schema = yup.object({
  itemId: yup.string().trim().required("Select an item"),
  batch: yup.string().trim(),
  newQty: yup
    .string()
    .required("New quantity is required")
    .test("non-negative", "Quantity cannot be negative", (v) => v !== "" && !Number.isNaN(Number(v)) && Number(v) >= 0),
  newUnits: yup
    .string()
    .test("non-negative", "Units cannot be negative", (v) => !v || (Number(v) >= 0 && Number.isInteger(Number(v)))),
  reason: yup.string().oneOf(["sold", "lost", "newstock", "adjust"]).default("adjust"),
});

type Values = yup.InferType<typeof schema>;

type StockItem = { id: string; name: string; pack?: string | null };
type BatchStock = { batch: string; qty: number };

export function ReconcileForm({ items, stockBatches }: { items: StockItem[]; stockBatches: Record<string, BatchStock[]> }) {
  const labels = useLabels();
  const [state, formAction] = useActionState<FormState, FormData>(reconcileStock, { status: "idle" });

  const form = useServerForm<Values>({
    initialValues: { itemId: "", batch: "", newQty: "0", newUnits: "0", reason: "adjust" },
    validationSchema: schema,
    action: formAction,
    state,
  });

  const selectedItem = items.find((item) => item.id === form.values.itemId);
  const factor = packFactor(selectedItem?.pack);
  const batches = stockBatches[form.values.itemId] ?? [];

  // Current qty for the selected batch
  const currentQty = useMemo(() => {
    const b = form.values.batch.trim().toUpperCase();
    if (!b) {
      // No batch specified: show total across all batches
      return batches.reduce((sum, s) => sum + s.qty, 0);
    }
    return batches.find((s) => s.batch === b)?.qty ?? 0;
  }, [batches, form.values.batch]);

  const newQty = Number(form.values.newQty);
  const delta = Number.isFinite(newQty) ? newQty - currentQty : 0;
  const isDecrease = delta < 0;
  const isIncrease = delta > 0;

  // Auto-select first batch when item changes
  useEffect(() => {
    const b = stockBatches[form.values.itemId];
    if (b && b.length === 1) {
      void form.setFieldValue("batch", b[0].batch, false);
    } else if (b && b.length > 1 && !form.values.batch) {
      void form.setFieldValue("batch", b[0].batch, false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.values.itemId]);

  // Auto-fill newQty with current qty on batch change
  useEffect(() => {
    const b = form.values.batch.trim().toUpperCase();
    const found = batches.find((s) => s.batch === b);
    if (found) {
      void form.setFieldValue("newQty", String(found.qty), true);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.values.batch, form.values.itemId]);

  useEffect(() => {
    if (!factor) return;
    const qty = Number(form.values.newQty);
    if (!Number.isFinite(qty) || qty < 0) return;
    const nextUnits = String(Math.trunc(qty * factor));
    if (form.values.newUnits !== nextUnits) {
      void form.setFieldValue("newUnits", nextUnits, true);
    }
  }, [factor, form, form.values.newQty, form.values.newUnits]);

  // Reset reason when direction changes
  useEffect(() => {
    if (isDecrease && form.values.reason === "newstock") {
      void form.setFieldValue("reason", "sold", false);
    } else if (isIncrease && (form.values.reason === "sold" || form.values.reason === "lost")) {
      void form.setFieldValue("reason", "newstock", false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDecrease, isIncrease]);

  return (
    <AppForm form={form} className="space-y-4">
      <RequiredFieldsNote />
      <Field label={labels.ITEM} htmlFor="itemId" error={fieldError(form, "itemId")} required>
        <Select {...bind(form, "itemId")}>
          <option value="">Choose item...</option>
          {items.map((item) => (
            <option key={item.id} value={item.id}>{item.name}</option>
          ))}
        </Select>
      </Field>
      {batches.length > 0 && (
        <Field label={labels.CODE} htmlFor="batch" error={fieldError(form, "batch")} hint={batches.length === 1 ? "Single batch" : "Select the batch to reconcile"}>
          <Select {...bind(form, "batch")}>
            {batches.map((s) => (
              <option key={s.batch || "__default__"} value={s.batch}>{s.batch || "(default)"} — qty: {s.qty}</option>
            ))}
          </Select>
        </Field>
      )}
      {batches.length === 0 && form.values.itemId && (
        <Field label={labels.CODE} htmlFor="batch" error={fieldError(form, "batch")} hint="No stock found — enter batch if needed">
          <Input {...bind(form, "batch")} placeholder="Optional batch" className="uppercase" />
        </Field>
      )}
      {selectedItem && <p className="text-xs text-[var(--text-muted)]">Current stock: <span className="font-semibold">{currentQty}</span></p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="New qty" htmlFor="newQty" error={fieldError(form, "newQty")} required hint="0 or more (decimal allowed)">
          <Input {...bind(form, "newQty")} type="number" step="0.001" min="0" />
        </Field>
        <Field label="New units" htmlFor="newUnits" error={fieldError(form, "newUnits")} hint={factor ? `Auto-calculated from pack (${selectedItem?.pack})` : "Whole units"}>
          <Input {...bind(form, "newUnits")} type="number" step="1" min="0" />
        </Field>
      </div>
      {(isDecrease || isIncrease) && (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
          <p className="mb-2 text-xs font-semibold text-[var(--text)]">
            {isDecrease ? `Decrease by ${Math.abs(delta)} — what happened?` : `Increase by ${delta} — what happened?`}
          </p>
          <div className="flex flex-col gap-1.5">
            {isDecrease && (
              <>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="radio" name="reason" value="sold" checked={form.values.reason === "sold"} onChange={form.handleChange} />
                  Sold but forgot to create invoice
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="radio" name="reason" value="lost" checked={form.values.reason === "lost"} onChange={form.handleChange} />
                  Lost / Damaged / Expired
                </label>
              </>
            )}
            {isIncrease && (
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="radio" name="reason" value="newstock" checked={form.values.reason === "newstock"} onChange={form.handleChange} />
                Received stock but forgot to create bill
              </label>
            )}
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="radio" name="reason" value="adjust" checked={form.values.reason === "adjust"} onChange={form.handleChange} />
              Just adjust (no document)
            </label>
          </div>
          {form.values.reason === "sold" && <p className="mt-2 text-xs text-[var(--text-muted)]">A manual invoice will be created for the difference at MRP.</p>}
          {form.values.reason === "lost" && <p className="mt-2 text-xs text-[var(--text-muted)]">An expense record will be created for the purchase cost of the lost items.</p>}
          {form.values.reason === "newstock" && <p className="mt-2 text-xs text-[var(--text-muted)]">A manual bill will be created for the difference at the last purchase rate.</p>}
        </div>
      )}
      <FormError state={state} />
      <Button type="submit" disabled={form.isSubmitting || !form.isValid}>
        <Save size={16} />{form.isSubmitting ? "Saving..." : "Reconcile stock"}
      </Button>
    </AppForm>
  );
}
