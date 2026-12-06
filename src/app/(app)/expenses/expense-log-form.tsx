"use client";
import { useActionState } from "react";
import { submitFormAction } from "@/lib/form-action";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { saveExpenseLog, type FormState } from "./actions";

type ExpenseLogItem = {
  id: string;
  expense: string;
  description: string | null;
  entry_date: string;
  discount: unknown;
  markup: unknown;
  rate: unknown;
  qty: unknown;
  amount: unknown;
};

export function ExpenseLogForm({ item, codes }: { item: ExpenseLogItem | null; codes: { expense: string }[] }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(saveExpenseLog, { status: "idle" });
  return (
    <form onSubmit={submitFormAction(formAction)} className="space-y-4">
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <Field label="Expense" htmlFor="expense" error={state.errors?.expense}>
        <Select id="expense" name="expense" defaultValue={item?.expense ?? ""} required>
          <option value="">Choose expense...</option>
          {codes.map((c) => <option key={c.expense} value={c.expense}>{c.expense}</option>)}
        </Select>
      </Field>
      <Field label="Date" htmlFor="entryDate"><Input id="entryDate" name="entryDate" type="date" defaultValue={item?.entry_date ?? new Date().toISOString().slice(0,10)} required /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Qty" htmlFor="qty"><Input id="qty" name="qty" type="number" step="0.001" min="0.001" defaultValue={String(item?.qty ?? 1)} /></Field>
        <Field label="Rate" htmlFor="rate"><Input id="rate" name="rate" type="number" step="0.01" min="0" defaultValue={String(item?.rate ?? 0)} /></Field>
        <Field label="Discount" htmlFor="discount"><Input id="discount" name="discount" type="number" step="0.01" min="0" defaultValue={String(item?.discount ?? 0)} /></Field>
        <Field label="Markup" htmlFor="markup"><Input id="markup" name="markup" type="number" step="0.01" min="0" defaultValue={String(item?.markup ?? 0)} /></Field>
      </div>
      <Field label="Description" htmlFor="description"><Textarea id="description" name="description" defaultValue={item?.description ?? ""} /></Field>
      {state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <Button type="submit" disabled={pending}><Save size={16} />{pending ? "Saving..." : item ? "Save changes" : "Add log"}</Button>
    </form>
  );
}
