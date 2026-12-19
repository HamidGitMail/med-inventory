"use client";

import Link from "next/link";
import { useActionState, useMemo } from "react";
import { Save, X } from "lucide-react";
import * as yup from "yup";

import { Button, buttonClasses } from "@/components/ui/button";
import { Field, Input, Label, RequiredFieldsNote, Select, Textarea } from "@/components/ui/form-controls";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { salutations, statusName, statusOptions } from "@/lib/accounts";
import { normalizeEmail, normalizePhone, type AccountType } from "@/lib/validation";

import { saveAccount, type FormState } from "./actions";

export type AccountDefaults = {
  id: string;
  type: AccountType;
  code: string;
  salutation: string | null;
  firstName: string | null;
  middleName: string | null;
  lastName: string | null;
  parent: string | null;
  home?: string;
  workContact?: string;
  fax?: string;
  skype?: string;
  facebook?: string;
  groupId: string | null;
  status: number;
  website: string | null;
  memo: string | null;
  openingBalance: number;
  openingDate?: string | null;
  creditDays?: number;
  licenseNumber?: string | null;
  gstTinNumber?: string | null;
  cstNumber?: string | null;
  stateCode?: string | null;
  phone: string | null;
  mobile: string | null;
  email: string | null;
  address1: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
};

type GroupOption = { id: string; name: string; domain: string };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <legend className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

type ExistingAccount = {
  id: string;
  code: string;
  phone: string | null;
  mobile: string | null;
  email: string | null;
};

function makeSchema(existingAccounts: ExistingAccount[], currentId: string) {
  const others = existingAccounts.filter((row) => row.id !== currentId);
  const usedCodes = new Set(
    others.map((row) => row.code.trim().toLocaleLowerCase()).filter(Boolean)
  );
  const usedPhones = new Set(
    others.flatMap((row) =>
      [row.phone, row.mobile]
        .map((value) => normalizePhone(value ?? ""))
        .filter(Boolean)
    )
  );
  const usedEmails = new Set(
    others.map((row) => normalizeEmail(row.email ?? "")).filter(Boolean)
  );
  const uniquePhone = (value: string | undefined) => {
    const phone = normalizePhone(value ?? "");
    return !phone || !usedPhones.has(phone);
  };
  const uniqueEmail = (value: string | undefined) => {
    const email = normalizeEmail(value ?? "");
    return !email || !usedEmails.has(email);
  };

  return yup.object({
    id: yup.string(),
    type: yup.string().oneOf(["CUSTOMER", "DISTRIBUTOR"]).required(),
    firstName: yup.string().trim().required("First name is required").max(60, "First name is too long"),
    middleName: yup.string().max(60, "Middle name is too long"),
    lastName: yup.string().trim().required("Last name is required").max(60, "Last name is too long"),
    salutation: yup.string(),
    parent: yup.string().max(120, "Parent / firm name is too long"),
    groupId: yup.string(),
    status: yup.string().required("Status is required"),
    phone: yup
      .string()
      .max(30, "Phone number is too long")
      .test("unique-phone", "Another account already uses this phone number", uniquePhone),
    mobile: yup
      .string()
      .max(30, "Mobile number is too long")
      .test("unique-mobile", "Another account already uses this phone number", uniquePhone),
    home: yup.string().max(30, "Home phone is too long"),
    workContact: yup.string().max(30, "Work phone is too long"),
    fax: yup.string().max(30, "Fax is too long"),
    skype: yup.string().max(120, "Skype is too long"),
    facebook: yup.string().max(200, "Facebook is too long"),
    email: yup
      .string()
      .email("Enter a valid email address")
      .max(120, "Email is too long")
      .test("unique-email", "Another account already uses this email address", uniqueEmail),
    website: yup.string().max(200, "Website is too long"),
    address1: yup.string().max(200, "Address is too long"),
    city: yup.string().max(80, "City is too long"),
    state: yup.string().max(80, "State is too long"),
    zip: yup.string().max(20, "PIN / ZIP is too long"),
    openingBalance: yup.string().test("non-negative", "Opening balance cannot be negative", (v) => !v || Number(v) >= 0),
    openingDate: yup.string(),
    creditDays: yup.string().test("non-negative", "Credit days cannot be negative", (v) => !v || (Number(v) >= 0 && Number.isInteger(Number(v)))),
    gstTinNumber: yup.string().max(30, "GSTIN is too long"),
    cstNumber: yup.string().max(30, "CST number is too long"),
    licenseNumber: yup.string().max(60, "Licence number is too long"),
    stateCode: yup.string().max(2, "2-digit state code").matches(/^(\d{2})?$/, "Must be 2 digits"),
    memo: yup.string().max(2000, "Memo is too long"),
    code: yup
      .string()
      .test("unique-code", "That account code is already in use", (value) => {
        const code = (value ?? "").trim().toLocaleLowerCase();
        return !code || !usedCodes.has(code);
      }),
  });
}

type Values = yup.InferType<ReturnType<typeof makeSchema>>;

export function AccountForm({
  account,
  groups,
  nextCodes,
  existingAccounts,
}: {
  account: AccountDefaults | null;
  groups: GroupOption[];
  nextCodes: { customer: string; distributor: string };
  existingAccounts: ExistingAccount[];
}) {
  const [state, formAction] = useActionState<FormState, FormData>(saveAccount, { status: "idle" });
  const schema = useMemo(
    () => makeSchema(existingAccounts, account?.id ?? ""),
    [existingAccounts, account?.id]
  );

  const form = useServerForm<Values>({
    initialValues: {
      id: account?.id ?? "",
      type: account?.type ?? "CUSTOMER",
      code: account?.code ?? "",
      salutation: account?.salutation ?? "",
      firstName: account?.firstName ?? "",
      middleName: account?.middleName ?? "",
      lastName: account?.lastName ?? "",
      parent: account?.parent ?? "",
      groupId: account?.groupId ?? "",
      status: statusName(account?.status ?? 1),
      phone: account?.phone ?? "",
      mobile: account?.mobile ?? "",
      home: account?.home ?? "",
      workContact: account?.workContact ?? "",
      fax: account?.fax ?? "",
      skype: account?.skype ?? "",
      facebook: account?.facebook ?? "",
      email: account?.email ?? "",
      website: account?.website ?? "",
      address1: account?.address1 ?? "",
      city: account?.city ?? "",
      state: account?.state ?? "",
      zip: account?.zip ?? "",
      openingBalance: String(account?.openingBalance ?? 0),
      openingDate: account?.openingDate ?? "",
      creditDays: String(account?.creditDays ?? 0),
      gstTinNumber: account?.gstTinNumber ?? "",
      cstNumber: account?.cstNumber ?? "",
      licenseNumber: account?.licenseNumber ?? "",
      stateCode: account?.stateCode ?? "",
      memo: account?.memo ?? "",
    },
    validationSchema: schema,
    action: formAction,
    state,
  });

  const type = (form.values.type as AccountType) || "CUSTOMER";
  const groupOptions = groups.filter((group) => group.domain === type);
  const defaultGroup = type === "CUSTOMER" ? "ALL CUSTOMERS" : "ALL DISTRIBUTORS";

  return (
    <AppForm form={form} className="space-y-6">
      <RequiredFieldsNote />
      {account ? <input type="hidden" name="id" value={account.id} /> : null}

      <Section title="Type">
        <div className="grid grid-cols-2 gap-2">
          {(["CUSTOMER", "DISTRIBUTOR"] as const).map((option) => (
            <label
              key={option}
              className={`flex cursor-pointer items-center justify-center rounded-lg border px-3 py-2 text-sm font-medium transition ${
                type === option
                  ? "border-[var(--color-teal)] bg-[var(--color-teal)]/10 text-[var(--color-teal)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--row-hover)]"
              }`}
            >
              <input
                type="radio"
                name="type"
                value={option}
                checked={type === option}
                onChange={() => {
                  form.setFieldValue("type", option);
                  form.setFieldValue("groupId", "");
                }}
                onBlur={form.handleBlur}
                className="sr-only"
              />
              {option === "CUSTOMER" ? "Customer" : "Distributor"}
            </label>
          ))}
        </div>
      </Section>

      <Section title="Identity">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Code" htmlFor="code" error={fieldError(form, "code")} hint={account ? "Required" : "Auto-generated"}>
            {account ? (
              <Input {...bind(form, "code")} className="uppercase" />
            ) : (
              <p id="code" className="flex h-10 items-center rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text)]">
                {type === "CUSTOMER" ? nextCodes.customer : nextCodes.distributor}
                <span className="ml-2 text-xs font-normal text-[var(--text-muted)]">Auto-generated</span>
              </p>
            )}
          </Field>

          <Field label="Salutation" htmlFor="salutation" error={fieldError(form, "salutation")}>
            <Select {...bind(form, "salutation")}>
              <option value="">—</option>
              {salutations.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" htmlFor="firstName" error={fieldError(form, "firstName")} required>
            <Input {...bind(form, "firstName")} autoComplete="off" maxLength={60} />
          </Field>
          <Field label="Middle name" htmlFor="middleName" error={fieldError(form, "middleName")}>
            <Input {...bind(form, "middleName")} maxLength={60} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Last name" htmlFor="lastName" error={fieldError(form, "lastName")} required>
            <Input {...bind(form, "lastName")} maxLength={60} />
          </Field>
          <Field label="Parent / firm" htmlFor="parent" error={fieldError(form, "parent")}>
            <Input {...bind(form, "parent")} maxLength={120} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Group" htmlFor="groupId" error={fieldError(form, "groupId")}>
            <Select {...bind(form, "groupId")}>
              <option value="">{defaultGroup}</option>
              {groupOptions.map((group) => (
                <option key={group.id} value={group.id}>{group.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Status" htmlFor="status" error={fieldError(form, "status")} required>
            <Select {...bind(form, "status")}>
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
          </Field>
        </div>
      </Section>

      <Section title="Contact">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone" htmlFor="phone" error={fieldError(form, "phone")}>
            <Input {...bind(form, "phone")} maxLength={30} />
          </Field>
          <Field label="Mobile" htmlFor="mobile" error={fieldError(form, "mobile")}>
            <Input {...bind(form, "mobile")} maxLength={30} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Home phone" htmlFor="home" error={fieldError(form, "home")}>
            <Input {...bind(form, "home")} maxLength={30} />
          </Field>
          <Field label="Work phone" htmlFor="workContact" error={fieldError(form, "workContact")}>
            <Input {...bind(form, "workContact")} maxLength={30} />
          </Field>
          <Field label="Fax" htmlFor="fax" error={fieldError(form, "fax")}>
            <Input {...bind(form, "fax")} maxLength={30} />
          </Field>
          <Field label="Skype" htmlFor="skype" error={fieldError(form, "skype")}>
            <Input {...bind(form, "skype")} maxLength={120} />
          </Field>
          <Field label="Facebook" htmlFor="facebook" error={fieldError(form, "facebook")}>
            <Input {...bind(form, "facebook")} maxLength={200} />
          </Field>
        </div>
        <Field label="Email" htmlFor="email" error={fieldError(form, "email")} hint="Must be a valid email if provided">
          <Input {...bind(form, "email")} type="email" maxLength={120} />
        </Field>
        <Field label="Website" htmlFor="website" error={fieldError(form, "website")}>
          <Input {...bind(form, "website")} maxLength={200} />
        </Field>
      </Section>

      <Section title="Address">
        <Field label="Address" htmlFor="address1" error={fieldError(form, "address1")}>
          <Input {...bind(form, "address1")} maxLength={200} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="City" htmlFor="city" error={fieldError(form, "city")}>
            <Input {...bind(form, "city")} maxLength={80} />
          </Field>
          <Field label="State" htmlFor="state" error={fieldError(form, "state")}>
            <Input {...bind(form, "state")} maxLength={80} />
          </Field>
        </div>
        <Field label="PIN / ZIP" htmlFor="zip" error={fieldError(form, "zip")}>
          <Input {...bind(form, "zip")} maxLength={20} />
        </Field>
      </Section>

      <Section title="Opening balance">
        <Field label="Opening retainer / credit" htmlFor="openingBalance" error={fieldError(form, "openingBalance")} hint="0 or more">
          <Input {...bind(form, "openingBalance")} type="number" min="0" step="0.01" />
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {type === "CUSTOMER"
              ? "Added to this customer's retainer available. It is not counted as an unpaid invoice."
              : "Added to this distributor's credit available. It is not counted as an unpaid bill."}
          </p>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Opening as of" htmlFor="openingDate" error={fieldError(form, "openingDate")}>
            <Input {...bind(form, "openingDate")} type="date" />
          </Field>
          <Field label="Credit period (days)" htmlFor="creditDays" error={fieldError(form, "creditDays")} hint="0 or more">
            <Input {...bind(form, "creditDays")} type="number" min="0" step="1" />
          </Field>
        </div>
        <p className="-mt-2 text-xs text-[var(--text-muted)]">
          The credit period sets when open invoices or bills fall due for the ageing report and reminders.
        </p>
      </Section>

      <Section title="Tax and licence">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="GSTIN" htmlFor="gstTinNumber" error={fieldError(form, "gstTinNumber")}>
            <Input {...bind(form, "gstTinNumber")} maxLength={30} />
          </Field>
          <Field label="CST number" htmlFor="cstNumber" error={fieldError(form, "cstNumber")}>
            <Input {...bind(form, "cstNumber")} maxLength={30} />
          </Field>
        </div>
        <Field label="Licence number" htmlFor="licenseNumber" error={fieldError(form, "licenseNumber")}>
          <Input {...bind(form, "licenseNumber")} maxLength={60} />
        </Field>
        <Field label="GST state code" htmlFor="stateCode" error={fieldError(form, "stateCode")} hint="2-digit code (e.g. 27 for Maharashtra)">
          <Input {...bind(form, "stateCode")} maxLength={2} placeholder="27" />
        </Field>
      </Section>

      <Section title="Notes">
        <div>
          <Label htmlFor="memo">Memo</Label>
          <Textarea {...bind(form, "memo")} maxLength={2000} />
          {fieldError(form, "memo") ? <p className="mt-1 text-xs font-medium text-[var(--color-danger)]">{fieldError(form, "memo")}</p> : null}
        </div>
      </Section>

      {state.message ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
          {state.message}
        </p>
      ) : null}

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={form.isSubmitting || !form.isValid}>
          <Save size={16} />
          {form.isSubmitting ? "Saving..." : account ? "Save changes" : "Add account"}
        </Button>
        {account ? (
          <Link href="/accounts" className={buttonClasses("outline")}>
            <X size={16} />
            Cancel
          </Link>
        ) : null}
      </div>
    </AppForm>
  );
}
