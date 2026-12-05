"use client";
import { useActionState } from "react";
import { submitFormAction } from "@/lib/form-action";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form-controls";
import { saveExpenseCode, type FormState } from "./actions";

export function ExpenseCodeForm({ item }: { item: { id: string; expense: string; description: string | null; rate: unknown } | null }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(saveExpenseCode, { status: "idle" });
  return (
    <form onSubmit={submitFormAction(formAction)} className="space-y-4">
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <Field label="Expense name" htmlFor="expense" error={state.errors?.expense}>
        <Input id="expense" name="expense" defaultValue={item?.expense ?? ""} required />
      </Field>
      <Field label="Default rate" htmlFor="rate"><Input id="rate" name="rate" type="number" step="0.01" min="0" defaultValue={String(item?.rate ?? 0)} /></Field>
      <Field label="Description" htmlFor="description"><Textarea id="description" name="description" defaultValue={item?.description ?? ""} /></Field>
      {state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <Button type="submit" disabled={pending}><Save size={16} />{pending ? "Saving..." : item ? "Save changes" : "Add expense"}</Button>
    </form>
  );
}
