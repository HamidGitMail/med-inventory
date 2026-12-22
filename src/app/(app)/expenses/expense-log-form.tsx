"use client";
import { useActionState, useMemo } from "react";
import { Save } from "lucide-react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote, Select, Textarea } from "@/components/ui/form-controls";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { formatMoney } from "@/lib/utils";
import { saveExpenseLog, type FormState } from "./actions";

const num = (v: string | undefined) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const round2 = (v: number) => Math.round(v * 100) / 100;

const schema = yup.object({
  id: yup.string(),
  code: yup.string().trim().required("Select an expense"),
  date: yup.string().required("Date is required"),
  method: yup.string(),
  rate: yup.string().required("Rate is required").test("positive", "Rate must be greater than 0", (v) => Number(v) > 0),
  qty: yup.string().required("Qty is required").test("positive", "Qty must be greater than 0", (v) => Number(v) > 0),
  markup: yup.string(),
  discount: yup.string(),
  description: yup.string().max(500, "Description is too long"),
});

type Values = yup.InferType<typeof schema>;

export function ExpenseLogForm({
  codes,
  item,
}: {
  codes: { id: string; expense: string; rate: unknown }[];
  item: { id: string; expense_code: string | null; date: Date; method: string | null; rate: unknown; qty: unknown; markup: unknown; discount: unknown; description: string | null } | null;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(saveExpenseLog, { status: "idle" });

  const form = useServerForm<Values>({
    initialValues: {
      id: item?.id ?? "",
      code: item?.expense_code ?? "",
      date: item ? new Date(item.date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
      method: item?.method ?? "CASH",
      rate: item?.rate != null ? String(item.rate) : "",
      qty: item?.qty != null ? String(item.qty) : "1",
      markup: item?.markup ? String(item.markup) : "0",
      discount: item?.discount ? String(item.discount) : "0",
      description: item?.description ?? "",
    },
    validationSchema: schema,
    action: formAction,
    state,
  });

  const amount = useMemo(() => {
    return round2(num(form.values.rate) * num(form.values.qty) + num(form.values.markup) - num(form.values.discount));
  }, [form.values.rate, form.values.qty, form.values.markup, form.values.discount]);

  function onCodeChange(e: React.ChangeEvent<HTMLSelectElement>) {
    form.handleChange(e);
    const code = codes.find((c) => c.id === e.target.value);
    if (code && !form.values.rate) {
      form.setFieldValue("rate", code.rate == null || code.rate === "" ? "" : Number(code.rate).toFixed(2));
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
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Rate" htmlFor="rate" error={fieldError(form, "rate")} required>
          <Input {...bind(form, "rate")} type="number" step="0.01" min="0.01" />
        </Field>
        <Field label="Qty" htmlFor="qty" error={fieldError(form, "qty")} required>
          <Input {...bind(form, "qty")} type="number" step="1" min="1" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Markup" htmlFor="markup" error={fieldError(form, "markup")}>
          <Input {...bind(form, "markup")} type="number" step="0.01" min="0" />
        </Field>
        <Field label="Discount" htmlFor="discount" error={fieldError(form, "discount")}>
          <Input {...bind(form, "discount")} type="number" step="0.01" min="0" />
        </Field>
      </div>
      <div className="rounded-md bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--text)]">
        Amount: <span className="font-bold">{formatMoney(amount)}</span>
      </div>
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
