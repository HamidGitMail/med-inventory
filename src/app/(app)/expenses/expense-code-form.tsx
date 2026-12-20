"use client";
import { useActionState } from "react";
import { Save } from "lucide-react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote, Textarea } from "@/components/ui/form-controls";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { saveExpenseCode, type FormState } from "./actions";

const schema = yup.object({
  id: yup.string(),
  expense: yup.string().trim().required("Expense name is required").max(120, "Name is too long"),
  rate: yup.string().test("non-negative", "Rate cannot be negative", (v) => !v || Number(v) >= 0),
  description: yup.string().max(500, "Description is too long"),
});

type Values = yup.InferType<typeof schema>;

export function ExpenseCodeForm({ item }: { item: { id: string; expense: string; description: string | null; rate: unknown } | null }) {
  const [state, formAction] = useActionState<FormState, FormData>(saveExpenseCode, { status: "idle" });

  const form = useServerForm<Values>({
    initialValues: {
      id: item?.id ?? "",
      expense: item?.expense ?? "",
      rate: String(item?.rate ?? 0),
      description: item?.description ?? "",
    },
    validationSchema: schema,
    action: formAction,
    state,
  });

  return (
    <AppForm form={form} className="space-y-4" data-guide="expenses-code-form">
      <RequiredFieldsNote />
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <Field label="Expense name" htmlFor="expense" error={fieldError(form, "expense")} required>
        <Input {...bind(form, "expense")} maxLength={120} />
      </Field>
      <Field label="Default rate" htmlFor="rate" error={fieldError(form, "rate")} hint="0 or more">
        <Input {...bind(form, "rate")} type="number" step="0.01" min="0" />
      </Field>
      <Field label="Description" htmlFor="description" error={fieldError(form, "description")}>
        <Textarea {...bind(form, "description")} maxLength={500} />
      </Field>
      {state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <Button type="submit" disabled={form.isSubmitting || !form.isValid}>
        <Save size={16} />{form.isSubmitting ? "Saving..." : item ? "Save changes" : "Add expense"}
      </Button>
    </AppForm>
  );
}
