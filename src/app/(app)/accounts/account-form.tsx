"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { submitFormAction } from "@/lib/form-action";
import { Save, X } from "lucide-react";

import { Button, buttonClasses } from "@/components/ui/button";
import { Field, Input, Label, Select, Textarea } from "@/components/ui/form-controls";
import { salutations, statusName, statusOptions } from "@/lib/accounts";
import type { AccountType } from "@/lib/validation";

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
      <legend className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

export function AccountForm({
  account,
  groups,
  nextCodes,
}: {
  account: AccountDefaults | null;
  groups: GroupOption[];
  nextCodes: { customer: string; distributor: string };
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    saveAccount,
    { status: "idle" }
  );

  const [type, setType] = useState<AccountType>(account?.type ?? "CUSTOMER");
  const [groupId, setGroupId] = useState(account?.groupId ?? "");

  const groupOptions = groups.filter((group) => group.domain === type);
  const defaultGroup = type === "CUSTOMER" ? "ALL CUSTOMERS" : "ALL DISTRIBUTORS";

  return (
    <form onSubmit={submitFormAction(formAction)} className="space-y-6">
      {account ? <input type="hidden" name="id" value={account.id} /> : null}

      <Section title="Type">
        <div className="grid grid-cols-2 gap-2">
          {(["CUSTOMER", "DISTRIBUTOR"] as const).map((option) => (
            <label
              key={option}
              className={`flex cursor-pointer items-center justify-center rounded-lg border px-3 py-2 text-sm font-medium transition ${
                type === option
                  ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                  : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <input
                type="radio"
                name="type"
                value={option}
                checked={type === option}
                onChange={() => {
                  setType(option);
                  setGroupId("");
                }}
                className="sr-only"
              />
              {option === "CUSTOMER" ? "Customer" : "Distributor"}
            </label>
          ))}
        </div>
      </Section>

      <Section title="Identity">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Code" htmlFor="code" error={state.errors?.code}>
            {account ? (
              <Input
                id="code"
                name="code"
                defaultValue={account.code}
                className="uppercase"
              />
            ) : (
              <p id="code" className="flex h-10 items-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 text-sm font-medium text-slate-700">
                {type === "CUSTOMER" ? nextCodes.customer : nextCodes.distributor}
                <span className="ml-2 text-xs font-normal text-slate-400">Auto-generated</span>
              </p>
            )}
          </Field>

          <Field label="Salutation" htmlFor="salutation" error={state.errors?.salutation}>
            <Select
              id="salutation"
              name="salutation"
              defaultValue={account?.salutation ?? ""}
            >
              <option value="">—</option>
              {salutations.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" htmlFor="firstName" error={state.errors?.firstName}>
            <Input
              id="firstName"
              name="firstName"
              defaultValue={account?.firstName ?? ""}
              autoComplete="off"
              required
            />
          </Field>

          <Field label="Middle name" htmlFor="middleName" error={state.errors?.middleName}>
            <Input
              id="middleName"
              name="middleName"
              defaultValue={account?.middleName ?? ""}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Last name" htmlFor="lastName" error={state.errors?.lastName}>
            <Input
              id="lastName"
              name="lastName"
              defaultValue={account?.lastName ?? ""}
              required
            />
          </Field>

          <Field label="Parent / firm" htmlFor="parent" error={state.errors?.parent}>
            <Input id="parent" name="parent" defaultValue={account?.parent ?? ""} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Group" htmlFor="groupId" error={state.errors?.groupId}>
            <Select
              id="groupId"
              name="groupId"
              value={groupId}
              onChange={(event) => setGroupId(event.target.value)}
            >
              <option value="">{defaultGroup}</option>
              {groupOptions.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Status" htmlFor="status" error={state.errors?.status}>
            <Select
              id="status"
              name="status"
              defaultValue={statusName(account?.status ?? 1)}
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

      </Section>

      <Section title="Contact">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone" htmlFor="phone" error={state.errors?.phone}>
            <Input id="phone" name="phone" defaultValue={account?.phone ?? ""} />
          </Field>

          <Field label="Mobile" htmlFor="mobile" error={state.errors?.mobile}>
            <Input id="mobile" name="mobile" defaultValue={account?.mobile ?? ""} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Home phone" htmlFor="home">
            <Input id="home" name="home" defaultValue={account?.home ?? ""} />
          </Field>
          <Field label="Work phone" htmlFor="workContact">
            <Input id="workContact" name="workContact" defaultValue={account?.workContact ?? ""} />
          </Field>
          <Field label="Fax" htmlFor="fax">
            <Input id="fax" name="fax" defaultValue={account?.fax ?? ""} />
          </Field>
          <Field label="Skype" htmlFor="skype">
            <Input id="skype" name="skype" defaultValue={account?.skype ?? ""} />
          </Field>
          <Field label="Facebook" htmlFor="facebook">
            <Input id="facebook" name="facebook" defaultValue={account?.facebook ?? ""} />
          </Field>
        </div>

        <Field label="Email" htmlFor="email" error={state.errors?.email}>
          <Input
            id="email"
            name="email"
            type="email"
            defaultValue={account?.email ?? ""}
          />
        </Field>

        <Field label="Website" htmlFor="website" error={state.errors?.website}>
          <Input id="website" name="website" defaultValue={account?.website ?? ""} />
        </Field>
      </Section>

      <Section title="Address">
        <Field label="Address" htmlFor="address1" error={state.errors?.address1}>
          <Input id="address1" name="address1" defaultValue={account?.address1 ?? ""} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="City" htmlFor="city" error={state.errors?.city}>
            <Input id="city" name="city" defaultValue={account?.city ?? ""} />
          </Field>

          <Field label="State" htmlFor="state" error={state.errors?.state}>
            <Input id="state" name="state" defaultValue={account?.state ?? ""} />
          </Field>
        </div>

        <Field label="PIN / ZIP" htmlFor="zip" error={state.errors?.zip}>
          <Input id="zip" name="zip" defaultValue={account?.zip ?? ""} />
        </Field>
      </Section>

      <Section title="Opening balance">
        <Field
          label="Opening retainer / credit"
          htmlFor="openingBalance"
          error={state.errors?.openingBalance}
        >
          <Input
            id="openingBalance"
            name="openingBalance"
            type="number"
            min="0"
            step="0.01"
            defaultValue={account?.openingBalance ?? 0}
          />
          <p className="mt-1 text-xs text-slate-500">
            {type === "CUSTOMER"
              ? "Added to this customer's retainer available. It is not counted as an unpaid invoice."
              : "Added to this distributor's credit available. It is not counted as an unpaid bill."}
          </p>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Opening as of" htmlFor="openingDate" error={state.errors?.openingDate}>
            <Input
              id="openingDate"
              name="openingDate"
              type="date"
              defaultValue={account?.openingDate ?? ""}
            />
          </Field>
          <Field label="Credit period (days)" htmlFor="creditDays" error={state.errors?.creditDays}>
            <Input
              id="creditDays"
              name="creditDays"
              type="number"
              min="0"
              step="1"
              defaultValue={account?.creditDays ?? 0}
            />
          </Field>
        </div>
        <p className="-mt-2 text-xs text-slate-500">
          The credit period sets when open invoices or bills fall due for the ageing report and reminders.
        </p>
      </Section>

      <Section title="Tax and licence">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="GSTIN" htmlFor="gstTinNumber" error={state.errors?.gstTinNumber}>
            <Input id="gstTinNumber" name="gstTinNumber" defaultValue={account?.gstTinNumber ?? ""} />
          </Field>
          <Field label="CST number" htmlFor="cstNumber" error={state.errors?.cstNumber}>
            <Input id="cstNumber" name="cstNumber" defaultValue={account?.cstNumber ?? ""} />
          </Field>
        </div>
        <Field label="Licence number" htmlFor="licenseNumber" error={state.errors?.licenseNumber}>
          <Input id="licenseNumber" name="licenseNumber" defaultValue={account?.licenseNumber ?? ""} />
        </Field>
      </Section>

      <Section title="Notes">
        <div>
          <Label htmlFor="memo">Memo</Label>
          <Textarea id="memo" name="memo" defaultValue={account?.memo ?? ""} />
        </div>
      </Section>

      {state.message ? (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700"
        >
          {state.message}
        </p>
      ) : null}

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          <Save size={16} />
          {pending ? "Saving…" : account ? "Save changes" : "Add account"}
        </Button>
        {account ? (
          <Link href="/accounts" className={buttonClasses("outline")}>
            <X size={16} />
            Cancel
          </Link>
        ) : null}
      </div>
    </form>
  );
}
