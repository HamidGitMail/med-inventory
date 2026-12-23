"use client";

import { useActionState } from "react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote } from "@/components/ui/form-controls";
import { PasswordPolicy } from "@/components/ui/password-policy";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { changeMyPassword } from "./actions";
import type { SimpleFormState } from "@/lib/form-state";

const schema = yup.object({
  currentPassword: yup.string().required("Current password is required"),
  newPassword: yup.string().required("New password is required").min(8, "New password must be at least 8 characters"),
  confirmPassword: yup
    .string()
    .required("Confirm your new password")
    .oneOf([yup.ref("newPassword")], "Passwords do not match"),
});

type Values = yup.InferType<typeof schema>;

export function PasswordForm() {
  const [state, formAction] = useActionState<SimpleFormState, FormData>(changeMyPassword, { status: "idle" });

  const form = useServerForm<Values>({
    initialValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
    validationSchema: schema,
    action: formAction,
    state,
  });

  return (
    <AppForm form={form} className="space-y-4" data-guide="account-password-form">
      <RequiredFieldsNote />
      <Field label="Current password" htmlFor="currentPassword" error={fieldError(form, "currentPassword")} required>
        <Input {...bind(form, "currentPassword")} type="password" autoComplete="current-password" />
      </Field>
      <Field label="New password" htmlFor="newPassword" error={fieldError(form, "newPassword")} required>
        <Input {...bind(form, "newPassword")} type="password" autoComplete="new-password" />
        <PasswordPolicy inputName="newPassword" />
      </Field>
      <Field label="Confirm new password" htmlFor="confirmPassword" error={fieldError(form, "confirmPassword")} hint="Must match new password">
        <Input {...bind(form, "confirmPassword")} type="password" autoComplete="new-password" />
      </Field>

      {state.status === "error" && state.message ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p>
      ) : null}

      <Button type="submit" disabled={form.isSubmitting || !form.isValid}>
        {form.isSubmitting ? "Saving..." : "Change password"}
      </Button>
    </AppForm>
  );
}
