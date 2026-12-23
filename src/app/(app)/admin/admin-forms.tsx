"use client";

import { useActionState } from "react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote } from "@/components/ui/form-controls";
import { PasswordPolicy } from "@/components/ui/password-policy";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import type { SimpleFormState } from "@/lib/form-state";
import { policyError } from "@/lib/password-policy";
import { createShop, createSuperAdmin } from "./actions";

const shopSchema = yup.object({
  name: yup.string().trim().required("Shop name is required").max(120, "Name is too long"),
  city: yup.string().max(80, "City is too long"),
  phone: yup.string().max(30, "Phone is too long"),
  ownerLoginName: yup.string().trim().required("Owner login name is required").max(60, "Login name is too long"),
  ownerDisplayName: yup.string().max(120, "Display name is too long"),
  ownerPassword: yup.string().required("Owner password is required").test("policy", "", function (value) {
    if (!value) return true;
    const err = policyError(value, this.parent.ownerLoginName);
    return err ? this.createError({ message: err }) : true;
  }),
});

type ShopValues = yup.InferType<typeof shopSchema>;

export function CreateShopForm() {
  const [state, formAction] = useActionState<SimpleFormState, FormData>(createShop, { status: "idle" });
  const form = useServerForm<ShopValues>({
    initialValues: { name: "", city: "", phone: "", ownerLoginName: "", ownerDisplayName: "", ownerPassword: "" },
    validationSchema: shopSchema,
    action: formAction,
    state,
  });

  return (
    <AppForm form={form} className="space-y-4">
      <RequiredFieldsNote />
      <Field label="Shop name" htmlFor="name" error={fieldError(form, "name")} required>
        <Input {...bind(form, "name")} maxLength={120} />
      </Field>
      <Field label="City" htmlFor="city" error={fieldError(form, "city")}>
        <Input {...bind(form, "city")} maxLength={80} />
      </Field>
      <Field label="Phone" htmlFor="phone" error={fieldError(form, "phone")}>
        <Input {...bind(form, "phone")} maxLength={30} />
      </Field>
      <p className="pt-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Owner login</p>
      <Field label="Login name" htmlFor="ownerLoginName" error={fieldError(form, "ownerLoginName")} required>
        <Input {...bind(form, "ownerLoginName")} maxLength={60} />
      </Field>
      <Field label="Display name" htmlFor="ownerDisplayName" error={fieldError(form, "ownerDisplayName")}>
        <Input {...bind(form, "ownerDisplayName")} maxLength={120} />
      </Field>
      <Field label="Password" htmlFor="ownerPassword" error={fieldError(form, "ownerPassword")} required>
        <Input {...bind(form, "ownerPassword")} type="password" />
        <PasswordPolicy loginName={form.values.ownerLoginName} inputName="ownerPassword" />
      </Field>
      {state.status === "error" && state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <Button type="submit" disabled={form.isSubmitting || !form.isValid}>{form.isSubmitting ? "Creating..." : "Create shop"}</Button>
    </AppForm>
  );
}

const adminSchema = yup.object({
  loginName: yup.string().trim().required("Login name is required").max(60, "Login name is too long"),
  displayName: yup.string().max(120, "Display name is too long"),
  password: yup.string().required("Password is required").test("policy", "", function (value) {
    if (!value) return true;
    const err = policyError(value, this.parent.loginName);
    return err ? this.createError({ message: err }) : true;
  }),
});

type AdminValues = yup.InferType<typeof adminSchema>;

export function CreateSuperAdminForm() {
  const [state, formAction] = useActionState<SimpleFormState, FormData>(createSuperAdmin, { status: "idle" });
  const form = useServerForm<AdminValues>({
    initialValues: { loginName: "", displayName: "", password: "" },
    validationSchema: adminSchema,
    action: formAction,
    state,
  });

  return (
    <AppForm form={form} className="space-y-4">
      <Field label="Login name" htmlFor="loginName" error={fieldError(form, "loginName")} required>
        <Input {...bind(form, "loginName")} maxLength={60} />
      </Field>
      <Field label="Display name" htmlFor="displayName" error={fieldError(form, "displayName")}>
        <Input {...bind(form, "displayName")} maxLength={120} />
      </Field>
      <Field label="Password" htmlFor="password" error={fieldError(form, "password")} required>
        <Input {...bind(form, "password")} type="password" />
        <PasswordPolicy loginName={form.values.loginName} inputName="password" />
      </Field>
      {state.status === "error" && state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <Button type="submit" disabled={form.isSubmitting || !form.isValid}>{form.isSubmitting ? "Adding..." : "Add super admin"}</Button>
    </AppForm>
  );
}
