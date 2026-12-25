import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { listCustomLabels } from "@/lib/procedures";

import { LabelsForm } from "./labels-form";

const LABEL_KEYS = [
 { key: "ITEM", description: "Replaces \"Item\" everywhere — e.g. Medicine, Product" },
 { key: "CODE", description: "Replaces \"Batch\" everywhere — e.g. Code, Lot" },
 { key: "MARKUP", description: "Replaces \"Markup\" — e.g. GST, Tax" },
 { key: "MARKUPAMOUNT", description: "Replaces \"Markup Amount\" — e.g. GST Amount" },
 { key: "HSNCODE", description: "Replaces \"HSN Code\" — e.g. SAC Code" },
] as const;

export async function LabelsPanel({ shopId }: { shopId: string }) {
  const labels = await listCustomLabels(shopId);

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
    <Card className="max-w-2xl" data-guide="settings-labels">
      <CardHeader>
        <CardTitle>Labels</CardTitle>
        <p className="mt-1 text-sm text-[var(--text-muted)]">Rename column headers and UI terms used across invoices and bills.</p>
      </CardHeader>
      <CardBody>
        <LabelsForm fields={fields} />
      </CardBody>
    </Card>
  );
}
