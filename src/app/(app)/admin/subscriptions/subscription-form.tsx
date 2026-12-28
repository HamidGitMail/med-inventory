"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";
import type { SimpleFormState } from "@/lib/form-state";
import { createSubscription } from "./actions";

export function SubscriptionForm({
  shops,
  plans,
}: {
  shops: { id: string; name: string }[];
  plans: { id: string; name: string; periodDays: number }[];
}) {
  const [state, formAction, pending] = useActionState<SimpleFormState, FormData>(createSubscription, { status: "idle" });

  return (
    <form action={formAction} className="space-y-3">
      {state.status === "error" ? (
        <p className="rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{state.message}</p>
      ) : null}

      <Field label="Shop" htmlFor="shopId" required>
        <select name="shopId" required className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]">
          <option value="">Select shop</option>
          {shops.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </Field>

      <Field label="Plan" htmlFor="planId" required>
        <select name="planId" required className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]">
          <option value="">Select plan</option>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>{p.name} ({p.periodDays}d)</option>
          ))}
        </select>
      </Field>

      <Field label="Duration (days)" htmlFor="days">
        <Input name="days" type="number" defaultValue={30} min={1} max={3650} />
      </Field>

      <Button type="submit" variant="primary" className="w-full" disabled={pending}>
        Create subscription
      </Button>
    </form>
  );
}
