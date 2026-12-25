"use client";

import { useActionState } from "react";
import { Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";
import type { SimpleFormState } from "@/lib/form-state";
import { saveLabels } from "./actions";

type LabelField = { key: string; description: string; id: string; value: string };

export function LabelsForm({ fields }: { fields: LabelField[] }) {
  const [state, formAction, isPending] = useActionState<SimpleFormState, FormData>(saveLabels, { status: "idle" });
  return (
    <form action={formAction} className="space-y-4">
      {fields.map((f) => (
        <div key={f.key}>
          <input type="hidden" name={`id_${f.key}`} value={f.id} />
          <Field label={f.key} htmlFor={`val_${f.key}`}>
            <Input id={`val_${f.key}`} name={`val_${f.key}`} defaultValue={f.value} placeholder={f.key} maxLength={500} />
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">{f.description}</p>
          </Field>
        </div>
      ))}
      {state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <Button type="submit" disabled={isPending}><Save size={16} />{isPending ? "Saving..." : "Save labels"}</Button>
    </form>
  );
}
