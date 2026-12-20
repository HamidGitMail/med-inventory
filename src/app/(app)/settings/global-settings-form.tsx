"use client";

import { useActionState } from "react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote, Select } from "@/components/ui/form-controls";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import type { SimpleFormState } from "@/lib/form-state";
import { saveGlobalSettings } from "./actions";

const num = (label: string) => yup.string().test("num", label + " must be a valid number", (v) => v === "" || v === undefined || !Number.isNaN(Number(v))).test("min", label + " cannot be negative", (v) => v === "" || v === undefined || Number(v) >= 0);

const schema = yup.object({
  tabName: yup.string(),
  "gs__Currency": yup.string().trim().required("Currency is required").max(10, "Too long"),
  "gs__BillVAT": num("Default bill GST %"),
  "gs__BillDiscount": num("Default bill discount %"),
  "gs__InvoiceDiscount": num("Default invoice discount %"),
  "gs__InvoiceMarkup": num("Default invoice markup %"),
  "gs__SellQty": num("Default sell qty").test("gt", "Sell qty must be greater than 0", (v) => !v || Number(v) > 0),
  "gs__ReceiveQty": num("Default receive qty").test("gt", "Receive qty must be greater than 0", (v) => !v || Number(v) > 0),
  "gs__ExpiryAlertBefore": num("Expiry alert days"),
  "gs__LowStockAlert": num("Low stock threshold"),
  "gs__NegativeStock": yup.string().oneOf(["0", "1"], "Must be 0 or 1"),
  "gs__DirectPrint": yup.boolean(),
  "gs__HideRate": yup.boolean(),
  "gs__FetchCIC": yup.boolean(),
  "gs__AllowExpiredSale": yup.boolean(),
  "gs__FetchDIC": yup.boolean(),
  "gs__AutoBackupFreq": yup.string().oneOf(["off", "daily", "weekly", "monthly"], "Pick a frequency"),
});

type Values = yup.InferType<typeof schema>;

export function GlobalSettingsForm({ defaults }: { defaults: {
  currency: string; billVat: string; billDiscount: string; invoiceDiscount: string; invoiceMarkup: string;
  sellQty: string; receiveQty: string; expiryAlertBefore: string; lowStockAlert: string; negativeStock: string;
  directPrint: boolean; hideRate: boolean; fetchCic: boolean; allowExpiredSale: boolean; fetchDic: boolean;
  autoBackupFreq: string;
} }) {
  const [state, formAction] = useActionState<SimpleFormState, FormData>(saveGlobalSettings, { status: "idle" });
  const form = useServerForm<Values>({
    initialValues: {
      tabName: "General",
      "gs__Currency": defaults.currency,
      "gs__BillVAT": defaults.billVat,
      "gs__BillDiscount": defaults.billDiscount,
      "gs__InvoiceDiscount": defaults.invoiceDiscount,
      "gs__InvoiceMarkup": defaults.invoiceMarkup,
      "gs__SellQty": defaults.sellQty,
      "gs__ReceiveQty": defaults.receiveQty,
      "gs__ExpiryAlertBefore": defaults.expiryAlertBefore,
      "gs__LowStockAlert": defaults.lowStockAlert,
      "gs__NegativeStock": defaults.negativeStock,
      "gs__DirectPrint": defaults.directPrint,
      "gs__HideRate": defaults.hideRate,
      "gs__FetchCIC": defaults.fetchCic,
      "gs__AllowExpiredSale": defaults.allowExpiredSale,
      "gs__FetchDIC": defaults.fetchDic,
      "gs__AutoBackupFreq": defaults.autoBackupFreq,
    },
    validationSchema: schema,
    action: formAction,
    state,
  });

  const check = (name: keyof Values & string, label: string) => (
    <label className="flex items-center gap-2 text-sm text-[var(--text)]">
      <input type="hidden" name={name} value="0" />
      <input type="checkbox" name={name} value="1" checked={Boolean((form.values as any)[name])} onChange={form.handleChange} onBlur={form.handleBlur} className="rounded border-[var(--border)]" />
      {label}
    </label>
  );

  return (
    <AppForm form={form} className="space-y-6" data-guide="settings-global-form">
      <input type="hidden" name="tabName" value="General" />
      <RequiredFieldsNote />
      <div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Regional</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Currency" htmlFor="gs__Currency" error={fieldError(form, "gs__Currency")} hint="Shown with every amount" required>
            <Input {...bind(form, "gs__Currency")} placeholder="Rs" maxLength={10} />
          </Field>
        </div>
      </div>
      <div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Billing defaults</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Default bill GST %" htmlFor="gs__BillVAT" error={fieldError(form, "gs__BillVAT")}><Input {...bind(form, "gs__BillVAT")} type="number" step="0.0001" min="0" /></Field>
          <Field label="Default bill discount %" htmlFor="gs__BillDiscount" error={fieldError(form, "gs__BillDiscount")}><Input {...bind(form, "gs__BillDiscount")} type="number" step="0.0001" min="0" /></Field>
          <Field label="Default invoice discount %" htmlFor="gs__InvoiceDiscount" error={fieldError(form, "gs__InvoiceDiscount")}><Input {...bind(form, "gs__InvoiceDiscount")} type="number" step="0.0001" min="0" /></Field>
          <Field label="Default invoice markup %" htmlFor="gs__InvoiceMarkup" error={fieldError(form, "gs__InvoiceMarkup")}><Input {...bind(form, "gs__InvoiceMarkup")} type="number" step="0.0001" min="0" /></Field>
          <Field label="Default sell qty" htmlFor="gs__SellQty" error={fieldError(form, "gs__SellQty")} hint="Must be greater than 0"><Input {...bind(form, "gs__SellQty")} type="number" step="0.01" min="0.01" /></Field>
          <Field label="Default receive qty" htmlFor="gs__ReceiveQty" error={fieldError(form, "gs__ReceiveQty")} hint="Must be greater than 0"><Input {...bind(form, "gs__ReceiveQty")} type="number" step="0.01" min="0.01" /></Field>
        </div>
      </div>
      <div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Alerts &amp; behavior</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Expiry alert before (days)" htmlFor="gs__ExpiryAlertBefore" error={fieldError(form, "gs__ExpiryAlertBefore")}><Input {...bind(form, "gs__ExpiryAlertBefore")} type="number" step="1" min="0" /></Field>
          <Field label="Low stock threshold" htmlFor="gs__LowStockAlert" error={fieldError(form, "gs__LowStockAlert")}><Input {...bind(form, "gs__LowStockAlert")} type="number" step="1" min="0" /></Field>
          <Field label="Negative stock allowed (1=yes,0=no)" htmlFor="gs__NegativeStock" error={fieldError(form, "gs__NegativeStock")} hint="0 or 1"><Input {...bind(form, "gs__NegativeStock")} type="number" min="0" max="1" /></Field>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {check("gs__DirectPrint", "Direct print invoice/bill")}
          {check("gs__HideRate", "Hide rate on print")}
          {check("gs__FetchCIC", "Fetch customer item control defaults")}
          {check("gs__AllowExpiredSale", "Allow selling expired batches")}
          {check("gs__FetchDIC", "Fetch distributor item control defaults")}
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Auto-backup schedule" htmlFor="gs__AutoBackupFreq" error={fieldError(form, "gs__AutoBackupFreq")}>
            <Select {...bind(form, "gs__AutoBackupFreq")}>
              <option value="off">Off</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </Select>
          </Field>
        </div>
      </div>
      <div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Offers / pricing notes</p>
        <p className="text-sm text-[var(--text)]">Line-level free qty, discount and GST are supported on bills/invoices. Use the defaults above for standard pricing; item-specific pricing can be managed from item/account controls.</p>
      </div>
      {state.status === "error" && state.message ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p> : null}
      <Button type="submit" disabled={form.isSubmitting || !form.isValid}>{form.isSubmitting ? "Saving..." : "Save global settings"}</Button>
    </AppForm>
  );
}
