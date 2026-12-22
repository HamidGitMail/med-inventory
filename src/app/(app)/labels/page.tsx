import { Tag } from"lucide-react";

import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { Flash } from"@/components/ui/flash";
import { requireSession } from"@/lib/auth";
import { listCustomLabels } from"@/lib/procedures";

import { LabelsForm } from"./label-form";

export const instant = false;

const LABEL_KEYS = [
 { key: "ITEM", description: "Replaces \"Item\" everywhere — e.g. Medicine, Product" },
 { key: "CODE", description: "Replaces \"Batch\" everywhere — e.g. Code, Lot" },
 { key: "MARKUP", description: "Replaces \"Markup\" — e.g. GST, Tax" },
 { key: "MARKUPAMOUNT", description: "Replaces \"Markup Amount\" — e.g. GST Amount" },
 { key: "HSNCODE", description: "Replaces \"HSN Code\" — e.g. SAC Code" },
] as const;

export default async function LabelsPage({ searchParams }: { searchParams: Promise<{ flash?: string; error?: string }> }) {
 const session = await requireSession();
 const { flash, error } = await searchParams;
 const labels = await listCustomLabels(session.shopId);

 const labelMap: Record<string, { id: string; value: string }> = {};
 for (const l of labels) {
  labelMap[l.label_key] = { id: l.id, value: l.label_value ?? "" };
 }

 const fields = LABEL_KEYS.map((entry) => ({
  key: entry.key,
  description: entry.description,
  id: labelMap[entry.key]?.id ?? "",
  value: labelMap[entry.key]?.value ?? "",
 }));

 return (
  <div className="">
   <div className="mb-6" data-guide="labels-header">
    <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Custom labels</h1>
    <p className="mt-1 text-sm text-[var(--text-muted)]">Rename column headers and UI terms used across invoices and bills.</p>
   </div>
   <Flash message={flash} />
   {error ? <p role="alert" className="mb-5 rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p> : null}

   <div className="mx-auto max-w-xl">
    <Card data-guide="labels-form">
     <CardHeader>
      <div className="flex items-center gap-2">
       <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-teal)]/10 text-[var(--color-teal)]"><Tag size={18} /></div>
       <div>
        <CardTitle>Label settings</CardTitle>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">Set the display text for each field across invoices and bills.</p>
       </div>
      </div>
     </CardHeader>
     <CardBody>
      <LabelsForm fields={fields} />
     </CardBody>
    </Card>
   </div>
  </div>
 );
}
