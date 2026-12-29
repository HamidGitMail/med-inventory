"use client";

import { useActionState } from "react";
import { Plus } from "lucide-react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote } from "@/components/ui/form-controls";
import { AppForm, bind, fieldError, FormError, useServerForm } from "@/components/ui/app-form";
import type { SimpleFormState } from "@/lib/form-state";
import { saveRole } from "./actions";

const schema = yup.object({
  name: yup.string().trim().required("Role name is required").max(80, "Name is too long"),
  description: yup.string().max(200, "Description is too long"),
});

type Values = { name: string; description: string; shopId: string };

export function RoleForm({ shopId }: { shopId: string }) {
  const [state, formAction] = useActionState<SimpleFormState, FormData>(saveRole, { status: "idle" });
  const form = useServerForm<Values>({
    initialValues: { name: "", description: "", shopId },
    validationSchema: schema,
    action: formAction,
    state,
    toFormData: (values) => {
      const fd = new FormData();
      fd.append("name", values.name);
      fd.append("description", values.description);
      fd.append("shopId", values.shopId);
      return fd;
    },
  });
  return (
    <AppForm form={form} className="space-y-3" data-guide="roles-create-form">
      <RequiredFieldsNote />
      <Field label="Name" htmlFor="name" error={fieldError(form, "name")} required>
        <Input {...bind(form, "name")} placeholder="e.g. Cashier" maxLength={80} />
      </Field>
      <Field label="Description" htmlFor="description" error={fieldError(form, "description")}>
        <Input {...bind(form, "description")} placeholder="Optional" maxLength={200} />
      </Field>
      <FormError state={state} />
      <Button type="submit" disabled={form.isSubmitting || !form.isValid}><Plus size={16} />{form.isSubmitting ? "Creating..." : "Create role"}</Button>
    </AppForm>
  );
}
