"use client";

import { useActionState } from "react";
import { Save } from "lucide-react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote } from "@/components/ui/form-controls";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { useLabels } from"@/components/labels-context";
import type { SimpleFormState } from "@/lib/form-state";
import { saveItemDefault } from "./actions";

const numOpt = (label: string) => yup.string().test("num", label + " must be 0 or more", (v) => !v || (!Number.isNaN(Number(v)) && Number(v) >= 0));

const schema = yup.object({
  itemId: yup.string().required(),
  batch: yup.string().max(60, "Batch is too long"),
  defaultRate: numOpt("Default rate"),
  defaultMrp: numOpt("Default MRP"),
  billDiscount: numOpt("Bill discount"),
  billVat: numOpt("Bill GST"),
  invoiceDiscount: numOpt("Invoice discount"),
  invoiceMarkup: numOpt("Invoice markup"),
});

type Values = yup.InferType<typeof schema>;

export function ItemDefaultForm({ itemId }: { itemId: string }) {
  const labels = useLabels();
  const [state, formAction] = useActionState<SimpleFormState, FormData>(saveItemDefault, { status: "idle" });
  const form = useServerForm<Values>({
    initialValues: { itemId, batch: "", defaultRate: "", defaultMrp: "", billDiscount: "", billVat: "", invoiceDiscount: "", invoiceMarkup: "" },
    validationSchema: schema,
    action: formAction,
    state,
    validateOnMount: false,
  });

  return (
    <AppForm form={form} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="itemId" value={itemId} />
      <Field label={labels.CODE} htmlFor="batch" error={fieldError(form, "batch")} hint="Blank = all batches">
        <Input {...bind(form, "batch")} placeholder="Blank = all batches" maxLength={60} />
      </Field>
      <Field label="Default rate" htmlFor="defaultRate" error={fieldError(form, "defaultRate")} hint="0 or more">
        <Input {...bind(form, "defaultRate")} type="number" step="0.01" min="0" />
      </Field>
      <Field label="Default MRP" htmlFor="defaultMrp" error={fieldError(form, "defaultMrp")} hint="0 or more">
        <Input {...bind(form, "defaultMrp")} type="number" step="0.01" min="0" />
      </Field>
      <Field label="Bill discount %" htmlFor="billDiscount" error={fieldError(form, "billDiscount")} hint="0 or more">
        <Input {...bind(form, "billDiscount")} type="number" step="0.01" min="0" />
      </Field>
      <Field label="Bill GST %" htmlFor="billVat" error={fieldError(form, "billVat")} hint="0 or more">
        <Input {...bind(form, "billVat")} type="number" step="0.01" min="0" />
      </Field>
      <Field label="Invoice discount %" htmlFor="invoiceDiscount" error={fieldError(form, "invoiceDiscount")} hint="0 or more">
        <Input {...bind(form, "invoiceDiscount")} type="number" step="0.01" min="0" />
      </Field>
      <Field label={`Invoice ${labels.MARKUP.toLowerCase()} % (applied as GST)`} htmlFor="invoiceMarkup" error={fieldError(form, "invoiceMarkup")} hint="0 or more">
        <Input {...bind(form, "invoiceMarkup")} type="number" step="0.01" min="0" />
      </Field>
      <div className="sm:col-span-2 flex items-center justify-between gap-3">
        <p className="text-xs text-[var(--text-muted)]">Saving the same batch again updates it. Empty values fall back to the global settings.</p>
        <Button type="submit" disabled={form.isSubmitting || !form.isValid}><Save size={16} />{form.isSubmitting ? "Saving..." : "Save defaults"}</Button>
      </div>
      {state.status === "error" && state.message ? <p role="alert" className="sm:col-span-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
    </AppForm>
  );
}
