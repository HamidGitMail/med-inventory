"use client";

import { useActionState } from "react";
import { Save } from "lucide-react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote } from "@/components/ui/form-controls";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { saveLabelAction, type FormState } from "./actions";

const schema = yup.object({
  id: yup.string(),
  labelKey: yup.string().trim().required("Label key is required").max(120, "Key is too long"),
  labelValue: yup.string().max(500, "Value is too long"),
});

type Values = yup.InferType<typeof schema>;

export function LabelForm({ item }: { item: { id: string; label_key: string; label_value: string | null } | null }) {
  const [state, formAction] = useActionState<FormState, FormData>(saveLabelAction, { status: "idle" });
  const form = useServerForm<Values>({
    initialValues: { id: item?.id ?? "", labelKey: item?.label_key ?? "", labelValue: item?.label_value ?? "" },
    validationSchema: schema,
    action: formAction,
    state,
  });
  return (
    <AppForm form={form} className="space-y-4">
      <RequiredFieldsNote />
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <Field label="Label key" htmlFor="labelKey" error={fieldError(form, "labelKey")} required>
        <Input {...bind(form, "labelKey")} placeholder="e.g. invoice.footer" maxLength={120} />
      </Field>
      <Field label="Value" htmlFor="labelValue" error={fieldError(form, "labelValue")}>
        <Input {...bind(form, "labelValue")} placeholder="Label text" maxLength={500} />
      </Field>
      {state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <Button type="submit" disabled={form.isSubmitting || !form.isValid}><Save size={16} />{form.isSubmitting ? "Saving..." : item ? "Save changes" : "Add label"}</Button>
    </AppForm>
  );
}
