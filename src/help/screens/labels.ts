import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "labels",
  title: "Custom Labels",
  purpose: "Override UI labels and terms for your shop. Use this when your shop uses different terminology for standard fields (e.g. 'Product' instead of 'Item').",
  permissions: "Requires LABELS read to view, write to create/edit, delete to remove.",
  fields: [
    { field: "Key", meaning: "Internal label identifier", required: true, rules: "Must match one of the recognised label keys (e.g. ITEM, CODE, MARKUP)", example: "ITEM" },
    { field: "Value", meaning: "Display text to show instead", required: true, rules: "The text shown in the UI wherever the key is used", example: "Product" },
  ],
  howItWorks: [
    "The table shows each internal Key and its display Value.",
    "Click the pencil icon to edit a label, or the trash to delete one.",
    "To add a new override, enter the key and value in the form and save.",
    "Cancel clears edit mode.",
    "Changed labels take effect immediately across the app.",
  ],
  businessRules:
    `Label overrides are shop-specific.
Recognised keys include ITEM, CODE, MARKUP and others defined in the labels context.
Deleting a label override reverts to the default text.
This is for display text, not for data values — it does not rename items or accounts.`,
  workflow: `flowchart LR
    A[Add label override] --> B[UI text changes]
    B --> C[All screens use new label]`,
  commonErrors: [],
  relatedScreens: [
    { href: "/items", label: "Items", why: "ITEM label override affects the Items screen heading and forms" },
    { href: "/settings", label: "Settings", why: "Labels are a shop-level configuration" },
  ],
};

export default help;
