"use client";

import { useActionState } from "react";
import { Save } from "lucide-react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote, Select } from "@/components/ui/form-controls";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { reconcileStock, type FormState } from "./actions";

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

export function ReconcileForm({ items }: { items: { id: string; name: string }[] }) {
  const [state, formAction] = useActionState<FormState, FormData>(reconcileStock, { status: "idle" });

  const form = useServerForm<Values>({
    initialValues: { itemId: "", batch: "", newQty: "0", newUnits: "0" },
    validationSchema: schema,
    action: formAction,
    state,
  });

  return (
    <AppForm form={form} className="space-y-4">
      <RequiredFieldsNote />
      <Field label="Item" htmlFor="itemId" error={fieldError(form, "itemId")} required>
        <Select {...bind(form, "itemId")}>
          <option value="">Choose item...</option>
          {items.map((item) => (
            <option key={item.id} value={item.id}>{item.name}</option>
          ))}
        </Select>
      </Field>
      <Field label="Batch" htmlFor="batch" error={fieldError(form, "batch")} hint="Optional (leave blank for default batch)">
        <Input {...bind(form, "batch")} placeholder="Optional batch" className="uppercase" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="New qty" htmlFor="newQty" error={fieldError(form, "newQty")} required hint="0 or more">
          <Input {...bind(form, "newQty")} type="number" step="0.001" min="0" />
        </Field>
        <Field label="New units" htmlFor="newUnits" error={fieldError(form, "newUnits")}>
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
