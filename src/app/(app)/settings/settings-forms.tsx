"use client";

import { useActionState } from "react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { RequiredFieldsNote } from "@/components/ui/form-controls";
import { PasswordPolicy } from "@/components/ui/password-policy";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import type { SimpleFormState } from "@/lib/form-state";
import { changeIdRecord, restoreBackup, saveSettings, saveUser, uploadShopLogo } from "./actions";

const shopSchema = yup.object({
  name: yup.string().trim().required("Shop name is required").max(120, "Name is too long"),
  greeting: yup.string().max(200, "Greeting is too long"),
  address: yup.string().max(500, "Address is too long"),
  city: yup.string().max(80, "City is too long"),
  state: yup.string().max(80, "State is too long"),
  phone: yup.string().max(30, "Phone is too long"),
  email: yup.string().email("Enter a valid email address").max(120, "Email is too long"),
  pin: yup.string().max(20, "PIN is too long"),
  website: yup.string().max(200, "Website is too long"),
  licenseNumber: yup.string().max(60, "License number is too long"),
  gstTinNumber: yup.string().max(30, "GST/TIN number is too long"),
  cstNumber: yup.string().max(30, "CST number is too long"),
  stateCode: yup.string().max(2, "2-digit state code").matches(/^(\d{2})?$/, "Must be 2 digits (e.g. 27)"),
});
type ShopValues = yup.InferType<typeof shopSchema>;

export function ShopProfileForm({ defaults }: { defaults: { name: string; greeting: string; address: string; city: string; state: string; phone: string; email: string; pin: string; website: string; licenseNumber: string; gstTinNumber: string; cstNumber: string; stateCode: string } }) {
  const [state, formAction] = useActionState<SimpleFormState, FormData>(saveSettings, { status: "idle" });
  const form = useServerForm<ShopValues>({ initialValues: defaults, validationSchema: shopSchema, action: formAction, state });
  return (
    <AppForm form={form} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><RequiredFieldsNote /></div>
      <Field label="Shop name" htmlFor="name" error={fieldError(form, "name")} required><Input {...bind(form, "name")} maxLength={120} /></Field>
      <Field label="Greeting" htmlFor="greeting" error={fieldError(form, "greeting")}><Input {...bind(form, "greeting")} maxLength={200} /></Field>
      <div className="sm:col-span-2"><Field label="Address" htmlFor="address" error={fieldError(form, "address")}><Textarea {...bind(form, "address")} maxLength={500} /></Field></div>
      <Field label="City" htmlFor="city" error={fieldError(form, "city")}><Input {...bind(form, "city")} maxLength={80} /></Field>
      <Field label="State" htmlFor="state" error={fieldError(form, "state")}><Input {...bind(form, "state")} maxLength={80} /></Field>
      <Field label="Phone" htmlFor="phone" error={fieldError(form, "phone")}><Input {...bind(form, "phone")} maxLength={30} /></Field>
      <Field label="Email" htmlFor="email" error={fieldError(form, "email")} hint="Must be a valid email if provided"><Input {...bind(form, "email")} type="email" maxLength={120} /></Field>
      <Field label="PIN" htmlFor="pin" error={fieldError(form, "pin")}><Input {...bind(form, "pin")} maxLength={20} /></Field>
      <Field label="Website" htmlFor="website" error={fieldError(form, "website")}><Input {...bind(form, "website")} maxLength={200} /></Field>
      <Field label="License number" htmlFor="licenseNumber" error={fieldError(form, "licenseNumber")}><Input {...bind(form, "licenseNumber")} maxLength={60} /></Field>
      <Field label="GST/TIN number" htmlFor="gstTinNumber" error={fieldError(form, "gstTinNumber")}><Input {...bind(form, "gstTinNumber")} maxLength={30} /></Field>
      <Field label="CST number" htmlFor="cstNumber" error={fieldError(form, "cstNumber")}><Input {...bind(form, "cstNumber")} maxLength={30} /></Field>
      <Field label="GST state code" htmlFor="stateCode" error={fieldError(form, "stateCode")} hint="2-digit code (e.g. 27 for Maharashtra)"><Input {...bind(form, "stateCode")} maxLength={2} placeholder="27" /></Field>
      {state.status === "error" && state.message ? <p role="alert" className="sm:col-span-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <div className="sm:col-span-2"><Button type="submit" disabled={form.isSubmitting || !form.isValid}>{form.isSubmitting ? "Saving..." : "Save settings"}</Button></div>
    </AppForm>
  );
}

const changeIdSchema = yup.object({
  kind: yup.string().oneOf(["account", "bill", "invoice", "item"]).required("Select what to change"),
  oldValue: yup.string().trim().required("Current ID is required").max(120, "Value is too long"),
  newValue: yup.string().trim().required("New ID is required").max(120, "Value is too long").notOneOf([yup.ref("oldValue")], "New ID must be different"),
});
type ChangeIdValues = yup.InferType<typeof changeIdSchema>;

export function ChangeIdForm() {
  const [state, formAction] = useActionState<SimpleFormState, FormData>(changeIdRecord, { status: "idle" });
  const form = useServerForm<ChangeIdValues>({ initialValues: { kind: "account", oldValue: "", newValue: "" }, validationSchema: changeIdSchema, action: formAction, state });
  return (
    <AppForm form={form} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><RequiredFieldsNote /></div>
      <Field label="What to change" htmlFor="kind" error={fieldError(form, "kind")} required>
        <Select {...bind(form, "kind")}>
          <option value="account">Account code</option>
          <option value="bill">Bill number</option>
          <option value="invoice">Invoice number</option>
          <option value="item">Item name</option>
        </Select>
      </Field>
      <div />
      <Field label="Current ID" htmlFor="oldValue" error={fieldError(form, "oldValue")} required>
        <Input {...bind(form, "oldValue")} maxLength={120} />
      </Field>
      <Field label="New ID" htmlFor="newValue" error={fieldError(form, "newValue")} required>
        <Input {...bind(form, "newValue")} maxLength={120} />
      </Field>
      {state.status === "error" && state.message ? <p role="alert" className="sm:col-span-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <div className="sm:col-span-2"><Button type="submit" disabled={form.isSubmitting || !form.isValid}>{form.isSubmitting ? "Changing..." : "Change ID"}</Button></div>
    </AppForm>
  );
}

const userSchema = yup.object({
  loginName: yup.string().trim().required("Login name is required").max(60, "Login name is too long"),
  displayName: yup.string().max(120, "Display name is too long"),
  roleId: yup.string().trim().required("Select a role"),
  password: yup.string().required("Password is required").min(8, "Password must be at least 8 characters").max(128, "Password must be at most 128 characters"),
});
type UserValues = yup.InferType<typeof userSchema>;

export function AddUserForm({ roles }: { roles: { id: string; name: string }[] }) {
  const [state, formAction] = useActionState<SimpleFormState, FormData>(saveUser, { status: "idle" });
  const form = useServerForm<UserValues>({ initialValues: { loginName: "", displayName: "", roleId: roles[0]?.id ?? "", password: "" }, validationSchema: userSchema, action: formAction, state });
  return (
    <AppForm form={form} className="space-y-4">
      <RequiredFieldsNote />
      <Field label="Login name" htmlFor="loginName" error={fieldError(form, "loginName")} required><Input {...bind(form, "loginName")} maxLength={60} /></Field>
      <Field label="Display name" htmlFor="displayName" error={fieldError(form, "displayName")}><Input {...bind(form, "displayName")} maxLength={120} /></Field>
      <Field label="Role" htmlFor="roleId" error={fieldError(form, "roleId")} required>
        <Select {...bind(form, "roleId")}>
          <option value="">Select a role...</option>
          {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </Select>
      </Field>
      <Field label="Password" htmlFor="password" error={fieldError(form, "password")} required>
        <Input {...bind(form, "password")} type="password" />
        <PasswordPolicy inputName="password" />
      </Field>
      {state.status === "error" && state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <Button type="submit" disabled={form.isSubmitting || !form.isValid}>{form.isSubmitting ? "Adding..." : "Add user"}</Button>
    </AppForm>
  );
}

const restoreSchema = yup.object({
  confirm: yup.string().trim().required("Type RESTORE to confirm").oneOf(["RESTORE"], "Type RESTORE (all caps) to confirm"),
  backup: yup
    .mixed<File>()
    .nullable()
    .test("required", "Select a .json backup file", (value) => Boolean(value))
    .test("json", "Choose a .json backup file", (value) => !value || value.name.toLowerCase().endsWith(".json")),
});
type RestoreValues = { confirm: string; backup: File | null };

export function RestoreBackupForm() {
  const [state, formAction] = useActionState<SimpleFormState, FormData>(restoreBackup, { status: "idle" });
  const form = useServerForm<RestoreValues>({
    initialValues: { confirm: "", backup: null as File | null },
    validationSchema: restoreSchema,
    action: formAction,
    state,
    toFormData: (values) => {
      const fd = new FormData();
      fd.append("confirm", values.confirm);
      if (values.backup) fd.append("backup", values.backup);
      return fd;
    },
  });
  return (
    <AppForm form={form} className="space-y-4">
      <RequiredFieldsNote />
      <Field label="Backup file (.json)" htmlFor="backup" error={fieldError(form, "backup")} required hint="Select a .json backup file">
        <Input
          id="backup"
          name="backup"
          type="file"
          accept="application/json,.json"
          onChange={(event) => {
            form.setFieldValue("backup", event.currentTarget.files?.[0] ?? null);
            form.setFieldTouched("backup", true);
          }}
          onBlur={() => form.setFieldTouched("backup", true)}
        />
      </Field>
      <Field label="Type RESTORE to confirm" htmlFor="confirm" error={fieldError(form, "confirm")} required hint="Type RESTORE in all caps">
        <Input {...bind(form, "confirm")} autoComplete="off" placeholder="RESTORE" />
      </Field>
      {state.status === "error" && state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <Button type="submit" disabled={form.isSubmitting || !form.isValid}>{form.isSubmitting ? "Restoring..." : "Restore backup"}</Button>
    </AppForm>
  );
}

const logoSchema = yup.object({
  logo: yup
    .mixed<File>()
    .nullable()
    .test("required", "Select a logo image", (value) => Boolean(value))
    .test("type", "Choose a PNG or JPEG image", (value) => !value || ["image/png", "image/jpeg"].includes(value.type))
    .test("size", "Logo must be 1 MB or smaller", (value) => !value || value.size <= 1024 * 1024),
});
type LogoValues = { logo: File | null };

export function ShopLogoFormClient() {
  const [state, formAction] = useActionState<SimpleFormState, FormData>(uploadShopLogo, { status: "idle" });
  const form = useServerForm<LogoValues>({
    initialValues: { logo: null as File | null },
    validationSchema: logoSchema,
    action: formAction,
    state,
    toFormData: (values) => {
      const fd = new FormData();
      if (values.logo) fd.append("logo", values.logo);
      return fd;
    },
  });
  return (
    <AppForm form={form} className="flex flex-wrap items-end gap-3">
      <div className="w-full"><RequiredFieldsNote /></div>
      <Field label="Logo (PNG or JPEG, up to 1 MB)" htmlFor="logo" error={fieldError(form, "logo")} required>
        <Input
          id="logo"
          name="logo"
          type="file"
          accept="image/png,image/jpeg"
          onChange={(event) => {
            form.setFieldValue("logo", event.currentTarget.files?.[0] ?? null);
            form.setFieldTouched("logo", true);
          }}
          onBlur={() => form.setFieldTouched("logo", true)}
        />
      </Field>
      <Button type="submit" disabled={form.isSubmitting || !form.isValid}>{form.isSubmitting ? "Saving..." : "Save logo"}</Button>
      {state.status === "error" && state.message ? <p role="alert" className="w-full rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
    </AppForm>
  );
}
