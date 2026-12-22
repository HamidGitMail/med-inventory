export type LabelKey = "ITEM" | "CODE" | "MARKUP" | "MARKUPAMOUNT" | "HSNCODE";

export const DEFAULT_LABELS: Record<LabelKey, string> = {
  ITEM: "Item",
  CODE: "Batch",
  MARKUP: "Markup",
  MARKUPAMOUNT: "Markup Amount",
  HSNCODE: "HSN Code",
};
