"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";
import type { SimpleFormState } from "@/lib/form-state";
import { savePlan } from "./actions";

type PlanData = {
  id: string;
  name: string;
  slug: string;
  amount: number;
  periodDays: number;
  maxShops: number;
  description: string | null;
  features: string | null;
  isActive: boolean;
} | null;

export function PlanForm({ plan }: { plan: PlanData }) {
  const [state, formAction, pending] = useActionState<SimpleFormState, FormData>(savePlan, { status: "idle" });

  return (
    <form action={formAction} className="space-y-3">
      {plan ? <input type="hidden" name="id" value={plan.id} /> : null}

      {state.status === "error" ? (
        <p className="rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{state.message}</p>
      ) : null}

      <Field label="Name" htmlFor="name" required>
        <Input name="name" required defaultValue={plan?.name ?? ""} maxLength={120} placeholder="e.g. Monthly Pro" />
      </Field>
      <Field label="Slug" htmlFor="slug" required>
        <Input name="slug" required defaultValue={plan?.slug ?? ""} maxLength={60} placeholder="e.g. monthly-pro" />
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Amount (paise)" htmlFor="amount">
          <Input name="amount" type="number" defaultValue={plan?.amount ?? 0} min={0} />
        </Field>
        <Field label="Period (days)" htmlFor="periodDays">
          <Input name="periodDays" type="number" defaultValue={plan?.periodDays ?? 365} min={1} />
        </Field>
        <Field label="Max shops (-1=∞)" htmlFor="maxShops">
          <Input name="maxShops" type="number" defaultValue={plan?.maxShops ?? 1} min={-1} />
        </Field>
      </div>
      <Field label="Description" htmlFor="description">
        <Input name="description" defaultValue={plan?.description ?? ""} maxLength={255} />
      </Field>
      <Field label="Features (JSON array)" htmlFor="features">
        <Input name="features" defaultValue={plan?.features ?? '[]'} maxLength={1000} placeholder='["Feature 1","Feature 2"]' />
      </Field>
      <label className="flex items-center gap-2 text-sm text-[var(--text)]">
        <input type="checkbox" name="isActive" defaultChecked={plan?.isActive ?? true} className="rounded" />
        Active (visible for purchase)
      </label>

      <Button type="submit" variant="primary" className="w-full" disabled={pending}>
        {plan ? "Update plan" : "Create plan"}
      </Button>
    </form>
  );
}
