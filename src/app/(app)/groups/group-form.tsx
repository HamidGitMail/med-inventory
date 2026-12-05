"use client";

import Link from "next/link";
import { useActionState } from "react";
import { submitFormAction } from "@/lib/form-action";
import { Save, X } from "lucide-react";

import { Button, buttonClasses } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";

import { saveGroup, type FormState } from "./actions";

type GroupDefaults = {
  id: string;
  name: string;
  description: string | null;
  domain: "CUSTOMER" | "DISTRIBUTOR" | "ITEM";
} | null;

export const domainLabels: Record<string, string> = {
  ITEM: "Items",
  CUSTOMER: "Customers",
  DISTRIBUTOR: "Distributors",
};

export function GroupForm({ group }: { group: GroupDefaults }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    saveGroup,
    { status: "idle" }
  );

  return (
    <form onSubmit={submitFormAction(formAction)} className="space-y-4">
      {group ? <input type="hidden" name="id" value={group.id} /> : null}

      <Field label="Group name" htmlFor="name" error={state.errors?.name}>
        <Input
          id="name"
          name="name"
          defaultValue={group?.name ?? ""}
          placeholder="e.g. Antibiotics"
          required
        />
      </Field>

      <Field label="Contains" htmlFor="domain" error={state.errors?.domain}>
        <Select id="domain" name="domain" defaultValue={group?.domain ?? "ITEM"}>
          <option value="ITEM">Items</option>
          <option value="CUSTOMER">Customers</option>
          <option value="DISTRIBUTOR">Distributors</option>
        </Select>
      </Field>

      <Field
        label="Description"
        htmlFor="description"
        error={state.errors?.description}
      >
        <Textarea
          id="description"
          name="description"
          defaultValue={group?.description ?? ""}
          placeholder="Optional notes about this group"
        />
      </Field>

      {state.message ? (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700"
        >
          {state.message}
        </p>
      ) : null}

      <div className="flex items-center gap-2 pt-1">
        <Button type="submit" disabled={pending}>
          <Save size={16} />
          {pending ? "Savingâ€¦" : group ? "Save changes" : "Add group"}
        </Button>
        {group ? (
          <Link href="/groups" className={buttonClasses("outline")}>
            <X size={16} />
            Cancel
          </Link>
        ) : null}
      </div>
    </form>
  );
}
