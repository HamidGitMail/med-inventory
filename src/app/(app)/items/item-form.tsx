"use client";

import Link from "next/link";
import { useActionState, useMemo } from "react";
import { Save, X } from "lucide-react";
import * as yup from "yup";

import { Button, buttonClasses } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote, Select, Textarea } from "@/components/ui/form-controls";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { useLabels } from"@/components/labels-context";

import { saveItem, type FormState } from "./actions";

type ItemDefaults = {
  id: string;
  name: string;
  pack: string | null;
  location: string | null;
  manufacturer: string | null;
  description: string | null;
  groupId: string | null;
  barcode?: string | null;
  reorderLevel?: number | null;
} | null;

type ExistingItem = { id: string; name: string; barcode: string | null };

function normalizeLookup(value: string) {
  return value.trim().toLocaleLowerCase();
}

function makeSchema(existingItems: ExistingItem[], currentId: string, itemLabel = "Item") {
  return yup.object({
    id: yup.string(),
    name: yup
      .string()
      .trim()
      .required(`${itemLabel} name is required`)
      .max(120, "Name is too long")
      .test("unique-name", "An item with that name already exists", (value) => {
        const name = normalizeLookup(value ?? "");
        if (!name) return true;
        return !existingItems.some(
          (row) => row.id !== currentId && normalizeLookup(row.name) === name
        );
      }),
    pack: yup.string().max(60, "Pack is too long").matches(/^$|^\d+\*\d+$/, "Pack must be like 10*10 (numbers and * only)"),
    groupId: yup.string(),
    manufacturer: yup.string().max(120, "Manufacturer is too long"),
    location: yup.string().max(120, "Location is too long"),
    barcode: yup
      .string()
      .max(80, "Barcode is too long")
      .test("unique-barcode", "Another item already uses that barcode", (value) => {
        const barcode = normalizeLookup(value ?? "");
        if (!barcode) return true;
        return !existingItems.some(
          (row) => row.id !== currentId && normalizeLookup(row.barcode ?? "") === barcode
        );
      }),
    reorderLevel: yup
      .string()
      .test("non-negative", "Reorder level cannot be negative", (v) => !v || Number(v) >= 0),
    description: yup.string().max(1000, "Description is too long"),
  });
}

type Values = yup.InferType<ReturnType<typeof makeSchema>>;

export function ItemForm({
  item,
  groups,
  existingItems,
}: {
  item: ItemDefaults;
  groups: { id: string; name: string }[];
  existingItems: ExistingItem[];
}) {
  const labels = useLabels();
  const [state, formAction] = useActionState<FormState, FormData>(saveItem, { status: "idle" });
  const schema = useMemo(
    () => makeSchema(existingItems, item?.id ?? "", labels.ITEM),
    [existingItems, item?.id, labels.ITEM]
  );

  const form = useServerForm<Values>({
    initialValues: {
      id: item?.id ?? "",
      name: item?.name ?? "",
      pack: item?.pack ?? "1*1",
      groupId: item?.groupId ?? "",
      manufacturer: item?.manufacturer ?? "",
      location: item?.location ?? "",
      barcode: item?.barcode ?? "",
      reorderLevel: item?.reorderLevel != null ? String(item.reorderLevel) : "",
      description: item?.description ?? "",
    },
    validationSchema: schema,
    action: formAction,
    state,
  });

  return (
    <AppForm form={form} className="space-y-4">
      <RequiredFieldsNote />
      {item ? <input type="hidden" name="id" value={item.id} /> : null}

      <Field label={`${labels.ITEM} name`} htmlFor="name" error={fieldError(form, "name")} required>
        <Input {...bind(form, "name")} placeholder="e.g. Paracetamol 500mg" maxLength={120} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Pack" htmlFor="pack" error={fieldError(form, "pack")} hint="Format: number*number (e.g. 10*10)">
          <Input {...bind(form, "pack")} placeholder="e.g. 1*10" maxLength={60} />
        </Field>

        <Field label="Group" htmlFor="groupId" error={fieldError(form, "groupId")}>
          <Select {...bind(form, "groupId")}>
            <option value="">Ungrouped</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Manufacturer" htmlFor="manufacturer" error={fieldError(form, "manufacturer")}>
          <Input {...bind(form, "manufacturer")} placeholder="e.g. Cipla" maxLength={120} />
        </Field>

        <Field label="Location" htmlFor="location" error={fieldError(form, "location")}>
          <Input {...bind(form, "location")} placeholder="Rack / shelf" maxLength={120} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Barcode" htmlFor="barcode" error={fieldError(form, "barcode")}>
          <Input {...bind(form, "barcode")} placeholder="Scan or type" maxLength={80} />
        </Field>
        <Field label="Reorder level" htmlFor="reorderLevel" error={fieldError(form, "reorderLevel")} hint="Alert below this stock (0 or more)">
          <Input {...bind(form, "reorderLevel")} type="number" min="0" step="0.001" placeholder="e.g. 10" />
        </Field>
      </div>

      <Field label="Description" htmlFor="description" error={fieldError(form, "description")}>
        <Textarea {...bind(form, "description")} placeholder="Optional notes about this item" maxLength={1000} />
      </Field>

      {state.message ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
          {state.message}
        </p>
      ) : null}

      <div className="flex items-center gap-2 pt-1">
        <Button type="submit" disabled={form.isSubmitting || !form.isValid}>
          <Save size={16} />
          {form.isSubmitting ? "Saving..." : item ? "Save changes" : "Add item"}
        </Button>
        {item ? (
          <Link href="/items" className={buttonClasses("outline")}>
            <X size={16} />
            Cancel
          </Link>
        ) : null}
      </div>
    </AppForm>
  );
}
