"use client";

import { useActionState } from "react";
import { Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AppForm, useServerForm } from "@/components/ui/app-form";
import type { SimpleFormState } from "@/lib/form-state";
import { saveAccountItems } from "./actions";
import { AllowedItemsPicker } from "./allowed-items-picker";

export function AllowedItemsForm({
  accountId,
  items,
  defaultSelected,
}: {
  accountId: string;
  items: { id: string; name: string }[];
  defaultSelected: string[];
}) {
  const [state, formAction] = useActionState<SimpleFormState, FormData>(saveAccountItems, { status: "idle" });
  const form = useServerForm<{ accountId: string }>({
    initialValues: { accountId },
    validationSchema: undefined as any,
    action: formAction,
    state,
    validateOnMount: false,
  });

  return (
    <AppForm form={form} className="space-y-4">
      <input type="hidden" name="accountId" value={accountId} />
      <AllowedItemsPicker items={items} defaultSelected={defaultSelected} />
      {state.status === "error" && state.message ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p>
      ) : null}
      <Button type="submit" disabled={form.isSubmitting}><Save size={16} />{form.isSubmitting ? "Saving..." : "Save allowed items"}</Button>
    </AppForm>
  );
}
