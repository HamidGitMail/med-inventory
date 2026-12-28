import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "items",
  title: "Items",
  purpose:
    "Manage the product catalogue. Every item you sell or buy must exist here before it can appear on an invoice or bill line. Items hold the name, pack size, group, location, barcode and reorder level. Use the Default prices & taxes panel to set batch-specific defaults for rates, MRP, discounts and GST.",
  permissions: "Requires ITEMS read access to view, write access to create/edit, delete access to remove items or defaults.",
  fields: [
    { field: "Item name", meaning: "Product name used on invoices, bills and stock", required: true, rules: "Max 120 chars. Must be unique (case-insensitive) within the shop.", example: "Paracetamol 500mg" },
    { field: "Pack", meaning: "Pack size as units per strip × strips per box", required: false, rules: "Format: number*number (e.g. 10*10). Default 1*1.", example: "10*10" },
    { field: "Group", meaning: "Category for filtering and reporting", required: false, rules: "Must be an ITEM-domain group created in Groups screen.", example: "Antibiotics" },
    { field: "Manufacturer", meaning: "Maker or brand name", required: false, rules: "Max 120 chars.", example: "Cipla" },
    { field: "Location", meaning: "Physical rack or shelf location in your store", required: false, rules: "Max 120 chars.", example: "Rack A3" },
    { field: "Barcode", meaning: "Barcode or QR code for scanning", required: false, rules: "Max 80 chars. Must be unique (case-insensitive) within the shop.", example: "8901234567890" },
    { field: "Reorder level", meaning: "Stock quantity that triggers a low-stock alert", required: false, rules: "Must be 0 or a positive number. When on-hand stock drops to this level, it appears in dashboard alerts.", example: "10" },
    { field: "Description", meaning: "Free-text notes about the item", required: false, rules: "Max 1000 chars.", example: "Round white tablet, blister pack" },
  ],
  howItWorks: [
    "Search by item name, group or manufacturer using the search box.",
    "Click 'New item' to open a blank form on the right, or click an item name to edit it.",
    "Optional: in a new item form, use 'Create from photos' with 1–2 pictures of a medicine strip or box (Take photo or Choose images) to auto-fill name, pack, manufacturer, barcode and description, then review before saving.",
    "Fill in the item name (required) and other optional fields, then save.",
    "Duplicate names and barcodes are rejected — the check is case-insensitive.",
    "Use the % icon on any item row to open the Default prices & taxes panel.",
    "In the defaults panel, enter a batch name (blank = all batches), rate, MRP, bill discount/GST, and invoice discount/markup, then save.",
    "Defaults are looked up when the item is added to an invoice or bill line — matching by item name and batch.",
    "Use Export to download the current list, or Data Transfer for bulk import.",
  ],
  businessRules:
    `Duplicate detection:
• Name: case-insensitive match across all items in the shop. "Paracetamol 500mg" and "paracetamol 500mg" are considered the same.
• Barcode: same rule — case-insensitive, unique within the shop.

Default prices & taxes:
• A default with a blank batch applies to all batches of that item.
• A default with a specific batch applies only when that batch is selected on an invoice or bill line.
• Batch-specific defaults override the all-batches default.
• When you pick an item on a bill form, the system calls lookupItemDefaults(itemName, batch) and fills Rate, MRP, Discount and GST from the matching default.
• Saving a default for the same item+batch combination updates the existing row; duplicates are rejected.

Reorder level:
• When on-hand stock (from bills minus invoice sales) drops to or below the reorder level, the item appears in the dashboard's low-stock alerts.
• Setting reorder level to 0 or leaving it blank disables the alert for that item.

Pack format:
• Must be number*number (e.g. 10*10 means 10 strips of 10 units = 100 units total).
• The pack is used in stock calculations to convert quantities to units.`,
  workflow: `flowchart TD
    A[Create item] --> B{Unique name?}
    B -->|Yes| C[Save to catalogue]
    B -->|No| D[Error: duplicate name]
    C --> E[Set default prices]
    E --> F[Item ready for invoices & bills]
    C --> G[Set reorder level]
    G --> H[Low-stock alerts active]`,
  commonErrors: [
    { error: "An item with that name already exists", meaning: "Another item in the shop has the same name (case-insensitive)", fix: "Use a different name, or edit the existing item instead" },
    { error: "Another item already uses that barcode", meaning: "The barcode is already assigned to a different item", fix: "Check the barcode value, or clear it if entered by mistake" },
    { error: "Pack must be like 10*10", meaning: "Pack format is wrong — must be number*number", fix: "Enter the pack as digits*digits, e.g. 1*10 or 10*10" },
    { error: "A default for this item and batch already exists", meaning: "You tried to create a second default for the same item + batch combination", fix: "Edit the existing default instead, or use a different batch name" },
  ],
  relatedScreens: [
    { href: "/groups", label: "Groups", why: "Create ITEM-domain groups before assigning them to items" },
    { href: "/invoices", label: "Invoices", why: "Items are selected as line items when creating invoices" },
    { href: "/bills", label: "Bills", why: "Items are selected as line items when recording purchase bills" },
    { href: "/stock", label: "Stock", why: "Stock quantities come from bill purchases minus invoice sales" },
    { href: "/data-transfer", label: "Data Transfer", why: "Bulk import items from a spreadsheet" },
  ],
};

export default help;
