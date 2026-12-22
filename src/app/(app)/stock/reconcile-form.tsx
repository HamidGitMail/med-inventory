"use client";

import { useActionState, useEffect } from "react";
import { Save } from "lucide-react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote, Select } from "@/components/ui/form-controls";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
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
});

type Values = yup.InferType<typeof schema>;

export function ReconcileForm({ items }: { items: { id: string; name: string; pack?: string | null }[] }) {
  const labels = useLabels();
  const [state, formAction] = useActionState<FormState, FormData>(reconcileStock, { status: "idle" });

  const form = useServerForm<Values>({
    initialValues: { itemId: "", batch: "", newQty: "0", newUnits: "0" },
    validationSchema: schema,
    action: formAction,
    state,
  });

  const selectedItem = items.find((item) => item.id === form.values.itemId);
  const factor = packFactor(selectedItem?.pack);

  useEffect(() => {
    if (!factor) return;
    const qty = Number(form.values.newQty);
    if (!Number.isFinite(qty) || qty < 0) return;
    const nextUnits = String(Math.trunc(qty * factor));
    if (form.values.newUnits !== nextUnits) {
      void form.setFieldValue("newUnits", nextUnits, true);
    }
  }, [factor, form, form.values.newQty, form.values.newUnits]);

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
      <Field label={labels.CODE} htmlFor="batch" error={fieldError(form, "batch")} hint="Optional (leave blank for default batch)">
        <Input {...bind(form, "batch")} placeholder="Optional batch" className="uppercase" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="New qty" htmlFor="newQty" error={fieldError(form, "newQty")} required hint="0 or more (decimal allowed)">
          <Input {...bind(form, "newQty")} type="number" step="0.001" min="0" />
        </Field>
        <Field label="New units" htmlFor="newUnits" error={fieldError(form, "newUnits")} hint={factor ? `Auto-calculated from pack (${selectedItem?.pack})` : "Whole units"}>
          <Input {...bind(form, "newUnits")} type="number" step="1" min="0" />
        </Field>
      </div>
      {state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <Button type="submit" disabled={form.isSubmitting || !form.isValid}>
        <Save size={16} />{form.isSubmitting ? "Saving..." : "Reconcile stock"}
      </Button>
    </AppForm>
  );
}
