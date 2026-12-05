"use client";
import { useActionState } from "react";
import { submitFormAction } from "@/lib/form-action";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { reconcileStock, type FormState } from "./actions";

export function ReconcileForm({ items }: { items: { id: string; name: string }[] }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(reconcileStock, { status: "idle" });
  return (
    <form onSubmit={submitFormAction(formAction)} className="space-y-4">
      <Field label="Item" htmlFor="itemId" error={state.errors?.itemId}>
        <Select id="itemId" name="itemId" required defaultValue="">
          <option value="">Choose item...</option>
          {items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </Select>
      </Field>
      <Field label="Batch" htmlFor="batch" error={state.errors?.batch}><Input id="batch" name="batch" placeholder="Optional batch" className="uppercase" /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="New qty" htmlFor="newQty" error={state.errors?.newQty}><Input id="newQty" name="newQty" type="number" step="0.001" min="0" defaultValue="0" required /></Field>
        <Field label="New units" htmlFor="newUnits" error={state.errors?.newUnits}><Input id="newUnits" name="newUnits" type="number" step="1" min="0" defaultValue="0" /></Field>
      </div>
      {state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <Button type="submit" disabled={pending}><Save size={16} />{pending ? "Saving..." : "Reconcile stock"}</Button>
    </form>
  );
}
