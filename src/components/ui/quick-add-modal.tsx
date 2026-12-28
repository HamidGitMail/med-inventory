"use client";

import { useRef, useState, type ReactNode } from "react";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";

export type QuickAddField = {
  name: string;
  label: string;
  required?: boolean;
  placeholder?: string;
  defaultValue?: string;
};

export function QuickAddModal({
  open,
  onClose,
  title,
  fields,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  fields: QuickAddField[];
  onSave: (values: Record<string, string>) => Promise<string | null>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const values: Record<string, string> = {};
    for (const f of fields) values[f.name] = (fd.get(f.name) as string) ?? "";
    setSaving(true);
    setError(null);
    const err = await onSave(values);
    setSaving(false);
    if (err) setError(err);
    else onClose();
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full max-w-md rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl animate-fade-up">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-[var(--text)]">{title}</h3>
          <button type="button" onClick={onClose} className="grid h-7 w-7 place-items-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--row-hover)]">
            <X size={16} />
          </button>
        </div>

        {error ? (
          <p className="mb-3 rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
        ) : null}

        <form ref={formRef} onSubmit={handleSubmit} className="space-y-3">
          {fields.map((f) => (
            <Field key={f.name} label={f.label} htmlFor={`qa-${f.name}`} required={f.required}>
              <Input
                id={`qa-${f.name}`}
                name={f.name}
                required={f.required}
                placeholder={f.placeholder}
                defaultValue={f.defaultValue}
                maxLength={200}
                autoFocus={f === fields[0]}
              />
            </Field>
          ))}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : null}
              Save
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
