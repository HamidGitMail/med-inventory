"use client";

import { useActionState } from "react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { Field, Input, RequiredFieldsNote, Textarea } from "@/components/ui/form-controls";
import type { SimpleFormState } from "@/lib/form-state";
import { updateShop } from "./actions";

const schema = yup.object({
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
});

export type ShopDefaults = {
  id: string;
  name: string;
  greeting: string;
  address: string;
  city: string;
  state: string;
  phone: string;
  email: string;
  pin: string;
  website: string;
  licenseNumber: string;
  gstTinNumber: string;
  cstNumber: string;
};

type Values = Omit<ShopDefaults, "id">;

export function EditShopForm({ shop }: { shop: ShopDefaults }) {
  const [state, formAction] = useActionState<SimpleFormState, FormData>(updateShop, { status: "idle" });
  const { id, ...defaults } = shop;
  const form = useServerForm<Values>({
    initialValues: defaults,
    validationSchema: schema,
    action: formAction,
    state,
    toFormData: (values) => {
      const fd = new FormData();
      fd.append("shopId", id);
      for (const [key, value] of Object.entries(values)) fd.append(key, value);
      return fd;
    },
  });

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
      {state.status === "error" && state.message ? <p role="alert" className="sm:col-span-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <div className="sm:col-span-2"><Button type="submit" disabled={form.isSubmitting || !form.isValid}>{form.isSubmitting ? "Saving..." : "Save shop"}</Button></div>
    </AppForm>
  );
}
