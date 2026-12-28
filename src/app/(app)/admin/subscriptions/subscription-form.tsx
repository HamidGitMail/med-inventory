"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";
import type { SimpleFormState } from "@/lib/form-state";
import { createSubscription } from "./actions";

export function SubscriptionForm({
  users,
  plans,
}: {
  users: { id: string; loginName: string; displayName: string | null }[];
  plans: { id: string; name: string; periodDays: number; maxShops: number }[];
}) {
  const [state, formAction, pending] = useActionState<SimpleFormState, FormData>(createSubscription, { status: "idle" });

  return (
    <form action={formAction} className="space-y-3">
      {state.status === "error" ? (
        <p className="rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{state.message}</p>
      ) : null}

      <Field label="User" htmlFor="userId" required>
        <select name="userId" required className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]">
          <option value="">Select user</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>{u.displayName || u.loginName} ({u.loginName})</option>
          ))}
        </select>
      </Field>

      <Field label="Plan" htmlFor="planId" required>
        <select name="planId" required className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]">
          <option value="">Select plan</option>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>{p.name} ({p.maxShops === -1 ? "∞" : p.maxShops} shops, {p.periodDays}d)</option>
          ))}
        </select>
      </Field>

      <Field label="Duration (days)" htmlFor="days">
        <Input name="days" type="number" defaultValue={365} min={1} max={3650} />
      </Field>

      <label className="flex items-center gap-2 text-sm text-[var(--text)]">
        <input type="checkbox" name="free" value="on" className="rounded border-[var(--border)]" />
        Free (₹0 — no payment required)
      </label>

      <Button type="submit" variant="primary" className="w-full" disabled={pending}>
        Create subscription
      </Button>
    </form>
  );
}
