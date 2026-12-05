"use client";

import { useActionState, type ReactNode } from "react";

import { submitFormAction } from "@/lib/form-action";
import type { SimpleFormState } from "@/lib/form-state";

/**
 * Form for a server action that returns an error message instead of redirecting.
 * Submitting through onSubmit keeps the typed values when the action reports an error.
 */
export function StatefulForm({
  action,
  className,
  children,
}: {
  action: (prev: SimpleFormState, formData: FormData) => Promise<SimpleFormState>;
  className?: string;
  children: ReactNode;
}) {
  const [state, formAction, pending] = useActionState<SimpleFormState, FormData>(action, {
    status: "idle",
  });

  return (
    <form onSubmit={submitFormAction(formAction)} className={className} aria-busy={pending}>
      {state.status === "error" && state.message ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
          {state.message}
        </p>
      ) : null}
      {children}
    </form>
  );
}
