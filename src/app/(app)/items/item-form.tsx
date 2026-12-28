"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { Lock, Save, X } from "lucide-react";
import { BarcodeScannerButton } from "@/components/ui/barcode-scanner";
import * as yup from "yup";

import { Button, buttonClasses } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote, Textarea } from "@/components/ui/form-controls";
import { ImageExtractPicker } from "@/components/ui/image-extract-picker";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { useLabels } from"@/components/labels-context";
import type { ItemImageResult } from "@/lib/item-image-extract";

import { saveItem, type FormState } from "./actions";

type ItemDefaults = {
  id: string;
  name: string;
  pack: string | null;
  location: string | null;
  manufacturer: string | null;
  description: string | null;
  groupIds: string[];
  barcode?: string | null;
  reorderLevel?: number | null;
  nameLocked?: boolean;
  medicineId?: number | null;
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

  const [selectedGroupIds, setSelectedGroupIds] = useState<Set<string>>(
    new Set(item?.groupIds ?? [])
  );

  const form = useServerForm<Values>({
    initialValues: {
      id: item?.id ?? "",
      name: item?.name ?? "",
      pack: item?.pack ?? "1*1",
      manufacturer: item?.manufacturer ?? "",
      location: item?.location ?? "",
      barcode: item?.barcode ?? "",
      reorderLevel: item?.reorderLevel != null ? String(item.reorderLevel) : "",
      description: item?.description ?? "",
    },
    validationSchema: schema,
    action: formAction,
    state,
    toFormData: (values) => {
      const fd = new FormData();
      for (const [key, value] of Object.entries(values)) {
        if (value !== undefined && value !== null) fd.append(key, String(value));
      }
      for (const gid of selectedGroupIds) fd.append("groupIds", gid);
      if (item?.medicineId) fd.append("medicineId", String(item.medicineId));
      return fd;
    },
  });

  function applyExtractedItem(result: ItemImageResult) {
    const patch: Partial<Values> = {};
    if (result.name) patch.name = result.name;
    if (result.pack) patch.pack = result.pack;
    if (result.manufacturer) patch.manufacturer = result.manufacturer;
    if (result.barcode) patch.barcode = result.barcode;
    if (result.description) patch.description = result.description;
    if (Object.keys(patch).length > 0) {
      form.setValues({ ...form.values, ...patch }, true);
    }
  }

  return (
    <AppForm form={form} className="space-y-4">
      <RequiredFieldsNote />
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      {item?.medicineId ? <input type="hidden" name="medicineId" value={item.medicineId} /> : null}

      {!item ? (
        <ImageExtractPicker<ItemImageResult>
          endpoint="/api/items/extract"
          title="Create from photos"
          description="Upload 1–2 photos of a medicine strip or box. Name, pack, manufacturer, barcode and description are filled automatically — review before adding."
          actionLabel="Extract item details"
          busyLabel="Reading photos…"
          guide="items-image-import"
          onApply={applyExtractedItem}
          summary={(result) =>
            result.name
              ? `Filled "${result.name}". Review the details and click Add ${labels.ITEM.toLowerCase()}.`
              : "No product name was detected. Fill in the details below."
          }
        />
      ) : null}

      <Field label={`${labels.ITEM} name`} htmlFor="name" error={fieldError(form, "name")} required>
        <div className="relative">
          <Input {...bind(form, "name")} placeholder="e.g. Paracetamol 500mg" maxLength={120} readOnly={item?.nameLocked} className={item?.nameLocked ? "bg-[var(--surface-alt)] pr-9" : ""} />
          {item?.nameLocked ? <Lock size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" /> : null}
        </div>
      </Field>

      <Field label="Pack" htmlFor="pack" error={fieldError(form, "pack")} hint="Format: number*number (e.g. 10*10)">
        <Input {...bind(form, "pack")} placeholder="e.g. 1*10" maxLength={60} />
      </Field>

      <Field label="Groups" htmlFor="groupIds">
        <div className="max-h-36 overflow-y-auto rounded-md border border-[var(--border)] p-2">
          {groups.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">No groups available</p>
          ) : (
            groups.map((group) => (
              <label key={group.id} className="flex items-center gap-2 rounded px-1 py-0.5 text-sm hover:bg-[var(--bg-hover)] cursor-pointer">
                <input
                  type="checkbox"
                  name="groupIds"
                  value={group.id}
                  checked={selectedGroupIds.has(group.id)}
                  onChange={(e) => {
                    setSelectedGroupIds((prev) => {
                      const next = new Set(prev);
                      if (e.target.checked) next.add(group.id);
                      else next.delete(group.id);
                      return next;
                    });
                  }}
                  className="accent-[var(--primary)]"
                />
                {group.name}
              </label>
            ))
          )}
        </div>
      </Field>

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
          <div className="flex gap-1">
            <Input {...bind(form, "barcode")} placeholder="Scan or type" maxLength={80} className="flex-1" />
            <BarcodeScannerButton onScan={(code) => form.setFieldValue("barcode", code)} />
          </div>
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
