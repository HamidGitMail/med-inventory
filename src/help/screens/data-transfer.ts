import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "data-transfer",
  title: "Data Transfer",
  purpose: "Export shop data as CSV or Excel, or import items and accounts from prepared spreadsheets. Use templates to ensure the correct column format.",
  permissions: "Requires DATA_TRANSFER read to view, write to import.",
  fields: [
    { field: "Export entity", meaning: "What to download", required: true, rules: "Items, Accounts, Stock, Sales or Purchases", example: "Items" },
    { field: "Export format", meaning: "CSV or Excel", required: true, rules: "CSV for simple export, Excel for editing before re-import", example: "Excel" },
    { field: "Import entity", meaning: "What to upload", required: true, rules: "Items or Accounts", example: "Items" },
    { field: "Template", meaning: "Download template for the selected entity", required: false, rules: "Always download and use the template to avoid column mismatches", example: "items-template.xlsx" },
    { field: "Upload file", meaning: "Spreadsheet to import", required: true, rules: ".xlsx or .csv, max 25 MB", example: "items-import.xlsx" },
  ],
  howItWorks: [
    "Export: choose the entity and format, then download.",
    "Import: select the entity (Items or Accounts).",
    "Download the template for the selected entity.",
    "Fill in the template with your data.",
    "Upload the completed file (drag-drop or browse).",
    "Click 'Start import' to queue the job.",
    "Watch the progress panel for success and error counts.",
    "Items are matched by name, accounts by code when updating existing rows.",
    "Recent import jobs stay listed for reference.",
  ],
  businessRules:
    `Import matching:
• Items: matched by name (case-insensitive). Existing items are updated; new ones created.
• Accounts: matched by code. Existing accounts are updated; new ones created.

Import runs as a background job — does not block the UI.
Failed rows are reported with error details.
Always download the template first to avoid column-name mismatches.`,
  workflow: `flowchart TD
    A[Choose entity] --> B{Export or Import?}
    B -->|Export| C[Download CSV/Excel]
    B -->|Import| D[Download template]
    D --> E[Fill in data]
    E --> F[Upload file]
    F --> G[Start import job]
    G --> H[Review results]`,
  commonErrors: [
    { error: "Column mismatch", meaning: "Uploaded file has different column names than expected", fix: "Download the template and use its exact column names" },
    { error: "File too large", meaning: "Uploaded file exceeds 25 MB", fix: "Split the file into smaller batches" },
  ],
  relatedScreens: [
    { href: "/items", label: "Items", why: "Imported items appear in the catalogue" },
    { href: "/accounts", label: "Accounts", why: "Imported accounts appear in the accounts list" },
  ],
};

export default help;
