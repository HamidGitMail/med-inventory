"use client";

import Link from "next/link";
import { useActionState } from "react";
import { submitFormAction } from "@/lib/form-action";
import { Save, X } from "lucide-react";

import { Button, buttonClasses } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";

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

export function ItemForm({
  item,
  groups,
}: {
  item: ItemDefaults;
  groups: { id: string; name: string }[];
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    saveItem,
    { status: "idle" }
  );

  return (
    <form onSubmit={submitFormAction(formAction)} className="space-y-4">
      {item ? <input type="hidden" name="id" value={item.id} /> : null}

      <Field label="Item name" htmlFor="name" error={state.errors?.name}>
        <Input
          id="name"
          name="name"
          defaultValue={item?.name ?? ""}
          placeholder="e.g. Paracetamol 500mg"
          required
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Pack" htmlFor="pack" error={state.errors?.pack}>
          <Input
            id="pack"
            name="pack"
            defaultValue={item?.pack ?? ""}
            placeholder="e.g. 1*10"
          />
        </Field>

        <Field label="Group" htmlFor="groupId" error={state.errors?.groupId}>
          <Select
            id="groupId"
            name="groupId"
            defaultValue={item?.groupId ?? ""}
          >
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
        <Field
          label="Manufacturer"
          htmlFor="manufacturer"
          error={state.errors?.manufacturer}
        >
          <Input
            id="manufacturer"
            name="manufacturer"
            defaultValue={item?.manufacturer ?? ""}
            placeholder="e.g. Cipla"
          />
        </Field>

        <Field
          label="Location"
          htmlFor="location"
          error={state.errors?.location}
        >
          <Input
            id="location"
            name="location"
            defaultValue={item?.location ?? ""}
            placeholder="Rack / shelf"
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Barcode" htmlFor="barcode" error={state.errors?.barcode}>
          <Input
            id="barcode"
            name="barcode"
            defaultValue={item?.barcode ?? ""}
            placeholder="Scan or type"
          />
        </Field>
        <Field label="Reorder level" htmlFor="reorderLevel" error={state.errors?.reorderLevel}>
          <Input
            id="reorderLevel"
            name="reorderLevel"
            type="number"
            min="0"
            step="0.001"
            defaultValue={item?.reorderLevel ?? ""}
            placeholder="Alert below this stock"
          />
        </Field>
      </div>

      <Field
        label="Description"
        htmlFor="description"
        error={state.errors?.description}
      >
        <Textarea
          id="description"
          name="description"
          defaultValue={item?.description ?? ""}
          placeholder="Optional notes about this item"
        />
      </Field>

      {state.message ? (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700"
        >
          {state.message}
        </p>
      ) : null}

      <div className="flex items-center gap-2 pt-1">
        <Button type="submit" disabled={pending}>
          <Save size={16} />
          {pending ? "Saving…" : item ? "Save changes" : "Add item"}
        </Button>
        {item ? (
          <Link href="/items" className={buttonClasses("outline")}>
            <X size={16} />
            Cancel
          </Link>
        ) : null}
      </div>
    </form>
  );
}
