import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "invoices",
  title: "Invoices",
  purpose:
    "Create and manage sales invoices. Each invoice records a sale to a customer with line items (or a manual amount), calculates totals with tax and discount, tracks the amount paid and remaining balance. Invoices reduce stock when saved.",
  permissions: "Requires INVOICES read access to view, write to create/edit, delete to remove. Stock changes when an invoice is saved or deleted.",
  fields: [
    { field: "Invoice type", meaning: "Regular, Quick or Manual", required: true, rules: "Regular: linked customer + line items. Quick: temporary customer + line items. Manual: linked customer + flat amount.", example: "Regular" },
    { field: "Customer", meaning: "Account to bill (Regular/Manual)", required: true, rules: "Must be a Customer-type account. Quick invoices use a synthetic QuickInvoice account.", example: "Hamid Pharma" },
    { field: "Client name/phone", meaning: "Walk-in customer details (Quick only)", required: true, rules: "Quick invoices require at least a client name", example: "Walk-in customer" },
    { field: "Invoice date", meaning: "Date of the sale", required: true, rules: "Defaults to today", example: "2026-12-22" },
    { field: "Memo", meaning: "Internal note", required: false, rules: "Max 2000 chars. Not printed.", example: "Urgent order" },
    { field: "Line items", meaning: "Products sold", required: true, rules: "Required for Regular and Quick. Each line: item, batch, qty, rate, discount %, GST %. Amount calculated per line.", example: "Paracetamol × 10 @ Rs 5" },
    { field: "Amount (Manual)", meaning: "Flat invoice amount", required: true, rules: "Only for Manual type. Entered directly instead of line items.", example: "1500" },
    { field: "Markup % (Manual)", meaning: "Percentage added to amount", required: false, rules: "Manual invoices only", example: "5" },
    { field: "Discount % (Manual)", meaning: "Percentage subtracted from amount", required: false, rules: "Manual invoices only", example: "2" },
    { field: "Amount paid", meaning: "Payment received with this invoice", required: false, rules: "Recorded as a payment allocation. 0 means unpaid.", example: "500" },
    { field: "Payment method", meaning: "How the amount paid was settled", required: false, rules: "Cash (default), Cheque, Net banking, Debit card or Credit card. Shown on the payment in Payments.", example: "Cheque" },
    { field: "Receipt number", meaning: "Reference for the payment", required: false, rules: "Stored with the payment record", example: "REC-001" },
  ],
  howItWorks: [
    "Filter invoices by All, Unpaid or Paid using the status tabs.",
    "Search by invoice number, account name or memo.",
    "Optionally filter by date range.",
    "Click 'New invoice' to open the create form.",
    "Optional: click 'Speak details' in the Fill from voice panel and say each field name and value — customer name, patient name, item name, qty, rate and discount (e.g. 'customer name Sharma Medical patient name Rahim item name paracetamol qty 10 rate 50 discount 5'). Misspelled or phonetic field names are matched too — review all filled fields before saving.",
    "Choose invoice type: Regular (linked customer + items), Quick (walk-in + items) or Manual (customer + flat amount).",
    "For Regular/Quick: add line items — select item, batch, quantity, rate, discount and GST. The form calculates per-line amount and totals.",
    "Optional: click 'Show profit' to toggle a live profit estimate (revenue excl. GST minus latest purchase cost per item + batch). Lines or invoices below 5% profit turn red and saving is stopped until the rate is raised.",
    "For Manual: enter the total amount, optional markup % and discount %.",
    "Enter amount paid (if any) and save.",
    "Saving deducts stock for Regular/Quick invoices. Manual invoices do not affect stock.",
    "Use row actions to view line items, print, pay, edit or delete.",
  ],
  businessRules:
    `Invoice types:
1 = Regular: requires a Customer account + at least one line item. Stock is checked and deducted.
2 = Quick: uses a synthetic QuickInvoice account. Walk-in customer details (name, phone, address, email) are stored separately. Stock is checked and deducted.
3 = Manual: requires a Customer account + a flat amount. No line items, no stock changes.

Stock checks (Regular/Quick):
• The item picker, search, barcode scan and voice matching offer only catalogue items with stock on hand.
• Before saving, the system checks stock availability for each line item.
• If NegativeStock global setting is "0" (default), saving is blocked when stock is insufficient.
• If AllowExpiredSale is "0" (default), expired batches cannot be sold.
• Free-text lines (not in catalogue) skip the stock check.

Allowed items:
• If the customer account has an allowed-items list, only those items can appear on invoice lines.
• Blocked items are listed by name in the error message.

Line item calculation:
• Rate is the price after discount. Picking an item sets rate = MRP (less any item discount).
• Changing the rate recalculates discount % against MRP; changing the discount % recalculates the rate.
• Per line: amount = (qty − free) × rate, plus GST on that amount.
• Total = sum of all line amounts
• Amount paid creates a payment record linked to this invoice.

Balance:
• Balance = Invoice total − amount paid − subsequent payment allocations − credit note amounts.
• An invoice with balance = 0 shows as "Paid".

Editing:
• Editing re-runs stock checks and updates stock accordingly.
• The invoice number is auto-generated on creation and cannot be changed (use Change ID in Settings to rename).`,
  workflow: `flowchart TD
    A[New invoice] --> B{Type?}
    B -->|Regular| C[Select customer]
    B -->|Quick| D[Enter walk-in details]
    B -->|Manual| E[Select customer + enter amount]
    C --> F[Add line items]
    D --> F
    F --> G{Stock OK?}
    G -->|Yes| H[Save invoice]
    G -->|No| I[Error: insufficient stock]
    E --> H
    H --> J[Stock deducted]
    H --> K[Balance tracked]
    K --> L{Paid?}
    L -->|Full| M[Status: Paid]
    L -->|Partial/None| N[Status: Unpaid]`,
  statuses: [
    { status: "Unpaid", meaning: "Invoice has a remaining balance > 0", transitions: "Becomes Paid when balance reaches 0 through payments or credit notes" },
    { status: "Paid", meaning: "Invoice balance is 0", transitions: "Becomes Unpaid if a payment is deleted or reversed" },
  ],
  commonErrors: [
    { error: "Add at least one line item", meaning: "Regular/Quick invoice needs at least one product line", fix: "Add items using the line item form" },
    { error: "Choose an account for this invoice", meaning: "No customer selected for Regular/Manual type", fix: "Select a customer from the account picker" },
    { error: "Some items are not allowed for this account", meaning: "The customer has an allowed-items restriction", fix: "Remove the blocked items or update the account's allowed items list" },
    { error: "Insufficient stock", meaning: "NegativeStock is off and stock is too low", fix: "Reduce quantity, record a bill to add stock, or enable NegativeStock in global settings" },
    { error: "Batch expired", meaning: "AllowExpiredSale is off and the batch is past its expiry date", fix: "Choose a different batch, or enable AllowExpiredSale in global settings" },
    { error: "Quick invoices are unavailable", meaning: "The synthetic QuickInvoice account could not be created", fix: "Contact support — this is a system configuration issue" },
  ],
  relatedScreens: [
    { href: "/accounts", label: "Accounts", why: "Create customer accounts before invoicing" },
    { href: "/items", label: "Items", why: "Items must exist in catalogue before they can be added to invoice lines" },
    { href: "/payments", label: "Payments", why: "Record customer payments against unpaid invoices" },
    { href: "/credit-notes", label: "Credit Notes", why: "Issue credit notes to reduce what a customer owes" },
    { href: "/stock", label: "Stock", why: "Invoice lines deduct stock — check availability here" },
    { href: "/settings", label: "Settings", why: "NegativeStock and AllowExpiredSale settings control invoice validation" },
  ],
};

export default help;
