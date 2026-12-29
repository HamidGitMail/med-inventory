"use client";

import { useActionState } from "react";
import { Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AppForm, FormError, useServerForm } from "@/components/ui/app-form";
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
      <FormError state={state} />
      <Button type="submit" disabled={form.isSubmitting}><Save size={16} />{form.isSubmitting ? "Saving..." : "Save allowed items"}</Button>
    </AppForm>
  );
}
