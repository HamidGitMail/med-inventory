"use client";

import { ImageExtractPicker } from "@/components/ui/image-extract-picker";
import type { BillImageResult } from "@/lib/bill-image-types";

export function BillImageImport({
  onApply,
  disabled = false,
}: {
  onApply: (result: BillImageResult) => void;
  disabled?: boolean;
}) {
  return (
    <ImageExtractPicker<BillImageResult>
      endpoint="/api/bills/extract"
      title="Import from images"
      description="Upload up to 5 photos of the distributor bill or medicine strips. Additional uploads append items to the existing list. Bill number, date, distributor and lines are filled automatically — review before saving."
      actionLabel="Extract medicine details"
      busyLabel="Reading images…"
      guide="bills-image-import"
      disabled={disabled}
      onApply={onApply}
      summary={(result) =>
        `Filled ${result.lines.length} medicine line${result.lines.length === 1 ? "" : "s"}` +
        `${result.billNumber ? ` · Bill #${result.billNumber}` : ""}` +
        `${result.accountId ? " · distributor matched" : ""}. Review all values before saving.`
      }
    />
  );
}
