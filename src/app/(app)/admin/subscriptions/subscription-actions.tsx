"use client";

import { ConfirmAction } from "@/components/ui/confirm-action";
import { extendSubscription, updateSubscriptionStatus } from "./actions";

export function SubscriptionActions({ id, status }: { id: string; status: string }) {
  return (
    <div className="flex items-center justify-end gap-1">
      <ConfirmAction
        title="Extend subscription"
        message="Extend this subscription by 30 days?"
        confirmLabel="Extend"
        tone="primary"
        onConfirm={() => extendSubscription(id, 30)}
        className="rounded-[var(--radius-sm)] px-2 py-1 text-xs font-semibold text-[var(--color-teal)] hover:bg-[var(--row-hover)]"
      >
        +30d
      </ConfirmAction>
      {status === "ACTIVE" ? (
        <ConfirmAction
          title="Cancel subscription"
          message="Cancel this subscription? The user will lose access when it expires."
          confirmLabel="Cancel subscription"
          tone="danger"
          onConfirm={() => updateSubscriptionStatus(id, "CANCELLED")}
          className="rounded-[var(--radius-sm)] px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-[var(--row-hover)]"
        >
          Cancel
        </ConfirmAction>
      ) : (
        <ConfirmAction
          title="Activate subscription"
          message="Reactivate this subscription?"
          confirmLabel="Activate"
          tone="primary"
          onConfirm={() => updateSubscriptionStatus(id, "ACTIVE")}
          className="rounded-[var(--radius-sm)] px-2 py-1 text-xs font-semibold text-emerald-600 hover:bg-[var(--row-hover)]"
        >
          Activate
        </ConfirmAction>
      )}
    </div>
  );
}
