"use client";

import { Button } from "@/components/ui/button";
import { extendSubscription, updateSubscriptionStatus } from "./actions";

export function SubscriptionActions({ id, status }: { id: string; status: string }) {
  return (
    <div className="flex items-center justify-end gap-1">
      <button
        type="button"
        onClick={() => extendSubscription(id, 30)}
        className="rounded-[var(--radius-sm)] px-2 py-1 text-xs font-semibold text-[var(--color-teal)] hover:bg-[var(--row-hover)]"
      >
        +30d
      </button>
      {status === "ACTIVE" ? (
        <button
          type="button"
          onClick={() => updateSubscriptionStatus(id, "CANCELLED")}
          className="rounded-[var(--radius-sm)] px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-[var(--row-hover)]"
        >
          Cancel
        </button>
      ) : (
        <button
          type="button"
          onClick={() => updateSubscriptionStatus(id, "ACTIVE")}
          className="rounded-[var(--radius-sm)] px-2 py-1 text-xs font-semibold text-emerald-600 hover:bg-[var(--row-hover)]"
        >
          Activate
        </button>
      )}
    </div>
  );
}
