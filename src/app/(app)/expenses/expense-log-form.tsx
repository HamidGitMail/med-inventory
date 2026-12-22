"use client";
import { useActionState } from "react";
import { Save } from "lucide-react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote, Select, Textarea } from "@/components/ui/form-controls";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { saveExpenseLog, type FormState } from "./actions";

const schema = yup.object({
  id: yup.string(),
  code: yup.string().trim().required("Select an expense"),
  date: yup.string().required("Date is required"),
  method: yup.string(),
  amount: yup
    .string()
    .required("Amount is required")
    .test("positive", "Amount must be greater than 0", (v) => Number(v) > 0),
  description: yup.string().max(500, "Description is too long"),
});

type Values = yup.InferType<typeof schema>;

export function ExpenseLogForm({
  codes,
  item,
}: {
  codes: { id: string; expense: string; rate: unknown }[];
  item: { id: string; expense_code: string | null; date: Date; method: string | null; amount: unknown; description: string | null } | null;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(saveExpenseLog, { status: "idle" });

  const form = useServerForm<Values>({
    initialValues: {
      id: item?.id ?? "",
      code: item?.expense_code ?? "",
      date: item ? new Date(item.date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
      method: item?.method ?? "CASH",
      amount: String(item?.amount ?? ""),
      description: item?.description ?? "",
    },
    validationSchema: schema,
    action: formAction,
    state,
  });

  function onCodeChange(e: React.ChangeEvent<HTMLSelectElement>) {
    form.handleChange(e);
    const code = codes.find((c) => c.id === e.target.value);
    if (code && !form.values.amount) {
      form.setFieldValue("amount", code.rate == null || code.rate === "" ? "" : Number(code.rate).toFixed(2));
    }
  }

  return (
    <AppForm form={form} className="space-y-4" data-guide="expenses-log-form">
      <RequiredFieldsNote />
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <Field label="Expense" htmlFor="code" error={fieldError(form, "code")} required>
        <Select {...bind(form, "code")} onChange={onCodeChange}>
          <option value="">Select an expense...</option>
          {codes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.expense}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date" htmlFor="date" error={fieldError(form, "date")} required>
          <Input {...bind(form, "date")} type="date" />
        </Field>
        <Field label="Method" htmlFor="method" error={fieldError(form, "method")}>
          <Select {...bind(form, "method")}>
            <option value="CASH">Cash</option>
            <option value="CHEQUE">Cheque</option>
            <option value="TRANSFER">Bank transfer</option>
            <option value="OTHER">Other</option>
          </Select>
        </Field>
      </div>
      <Field label="Amount" htmlFor="amount" error={fieldError(form, "amount")} required hint="Must be greater than 0">
        <Input {...bind(form, "amount")} type="number" step="0.01" min="0.01" />
      </Field>
      <Field label="Description" htmlFor="description" error={fieldError(form, "description")}>
        <Textarea {...bind(form, "description")} maxLength={500} />
      </Field>
      {state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <Button type="submit" disabled={form.isSubmitting || !form.isValid}>
        <Save size={16} />{form.isSubmitting ? "Saving..." : item ? "Save changes" : "Log expense"}
      </Button>
    </AppForm>
  );
}
