"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Save, X } from "lucide-react";
import * as yup from "yup";

import { Button, buttonClasses } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote, Select, Textarea } from "@/components/ui/form-controls";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";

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

const schema = yup.object({
  id: yup.string(),
  name: yup.string().trim().required("Group name is required").max(120, "Name is too long"),
  domain: yup.string().oneOf(["CUSTOMER", "DISTRIBUTOR", "ITEM"], "Select a valid type").required("Select what this group contains"),
  description: yup.string().max(500, "Description is too long"),
});

type Values = yup.InferType<typeof schema>;

export function GroupForm({ group }: { group: GroupDefaults }) {
  const [state, formAction] = useActionState<FormState, FormData>(saveGroup, { status: "idle" });

  const form = useServerForm<Values>({
    initialValues: {
      id: group?.id ?? "",
      name: group?.name ?? "",
      domain: group?.domain ?? "ITEM",
      description: group?.description ?? "",
    },
    validationSchema: schema,
    action: formAction,
    state,
  });

  return (
    <AppForm form={form} className="space-y-4">
      <RequiredFieldsNote />
      {group ? <input type="hidden" name="id" value={group.id} /> : null}

      <Field label="Group name" htmlFor="name" error={fieldError(form, "name")} required>
        <Input {...bind(form, "name")} placeholder="e.g. Antibiotics" maxLength={120} />
      </Field>

      <Field label="Contains" htmlFor="domain" error={fieldError(form, "domain")} required>
        <Select {...bind(form, "domain")}>
          <option value="ITEM">Items</option>
          <option value="CUSTOMER">Customers</option>
          <option value="DISTRIBUTOR">Distributors</option>
        </Select>
      </Field>

      <Field label="Description" htmlFor="description" error={fieldError(form, "description")}>
        <Textarea {...bind(form, "description")} placeholder="Optional notes about this group" maxLength={500} />
      </Field>

      {state.message ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
          {state.message}
        </p>
      ) : null}

      <div className="flex items-center gap-2 pt-1">
        <Button type="submit" disabled={form.isSubmitting || !form.isValid}>
          <Save size={16} />
          {form.isSubmitting ? "Saving..." : group ? "Save changes" : "Add group"}
        </Button>
        {group ? (
          <Link href="/groups" className={buttonClasses("outline")}>
            <X size={16} />
            Cancel
          </Link>
        ) : null}
      </div>
    </AppForm>
  );
}
