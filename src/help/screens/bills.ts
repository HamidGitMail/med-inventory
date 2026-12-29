import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "bills",
  title: "Bills",
  purpose:
    "Record purchase bills from distributors. Bills add stock to your shop, track the amount payable, and feed into purchase reports and GST calculations. Each bill can be Regular (line items + stock), Quick (walk-in distributor + line items), or Manual (flat amount, no stock).",
  permissions: "Requires BILLS read access to view, write to create/edit, delete to remove. Bills with payments cannot be edited or deleted until payments are removed first.",
  fields: [
    { field: "Bill type", meaning: "Regular, Quick or Manual", required: true, rules: "Regular: linked distributor + line items + stock. Quick: temporary distributor + items + stock. Manual: linked distributor + flat amount, no stock.", example: "Regular" },
    { field: "Distributor", meaning: "Account to pay (Regular/Manual)", required: true, rules: "Must be a Distributor-type account", example: "ABC Pharma Ltd" },
    { field: "Bill number", meaning: "The distributor's bill/invoice number", required: true, rules: "Must be unique within the shop. Used for matching and audit.", example: "INV-2024-001" },
    { field: "Bill date", meaning: "Date on the distributor's bill", required: true, rules: "Defaults to today", example: "2026-12-20" },
    { field: "Client name/phone (Quick)", meaning: "Walk-in distributor details", required: true, rules: "Quick bills require client name", example: "Local supplier" },
    { field: "Memo", meaning: "Internal note", required: false, rules: "Max 2000 chars", example: "Quarterly order" },
    { field: "Line items", meaning: "Products purchased", required: true, rules: "Required for Regular/Quick. Each line: item, batch, qty, expiry, MRP, rate, discount %, GST %.", example: "Paracetamol × 100 @ Rs 3" },
    { field: "Amount (Manual)", meaning: "Flat bill amount", required: true, rules: "Manual bills only", example: "25000" },
    { field: "Amount paid", meaning: "Payment made with this bill", required: false, rules: "0 means unpaid. Creates a payment record.", example: "10000" },
    { field: "Payment method", meaning: "How the amount paid was settled", required: false, rules: "Cash (default), Cheque, Net banking, Debit card or Credit card. Shown on the payment in Payments.", example: "Cheque" },
  ],
  howItWorks: [
    "Filter by All, Unpaid or Paid using the status tabs.",
    "Search by bill number, distributor or memo. Optionally filter by date range.",
    "Click 'New bill' to start.",
    "Optional: use 'Import from images' with 1–2 photos of the bill or medicine strips (Take photo or Choose images) to auto-fill the header and medicine lines, then review every field.",
    "Optional: click 'Speak details' in the Fill from voice panel and say each field name and value — distributor/customer name, item name, qty, rate, batch, expiry, MRP, GST and free (e.g. 'customer name Sharma Medical item name paracetamol qty 10 rate 50 gst 12'). Review every filled field before saving.",
    "Choose bill type, then fill in the distributor (or walk-in details for Quick).",
    "For Regular/Quick: add line items with item, batch, quantity, expiry date, MRP, rate, discount and GST.",
    "For Manual: enter the flat amount with optional markup and discount percentages.",
    "Enter amount paid (if any) and save.",
    "Saving adds stock for Regular/Quick bills. Each line's item+batch+expiry creates or updates a stock record.",
    "Use row actions to view line items, print, pay, edit or delete.",
  ],
  businessRules:
    `Bill types:
1 = Regular: linked distributor + line items. Stock is added for each line.
2 = Quick: synthetic QuickBill account. Walk-in distributor details stored separately.
3 = Manual: linked distributor + flat amount. No line items, no stock changes.

Bill number uniqueness:
• The bill number must be unique within the shop.
• This is the number on the distributor's document, not an auto-generated ID.

Stock addition:
• Each line item on a Regular/Quick bill adds stock: the batch, expiry date, MRP and quantity are recorded.
• If a batch already exists for that item, the quantity is increased.
• Manual bills do not affect stock.

Allowed items:
• If the distributor account has an allowed-items list, only those items can appear on bill lines.

Editing constraints:
• Bills with payments attached cannot be edited. Error: "This bill has payments attached."
• Delete the payments first, then edit the bill.

Balance:
• Balance = Bill amount − amount paid − subsequent payments − distributor credit note amounts.
• A bill with balance = 0 is "Paid".

Deletion:
• Cannot delete a bill that has payments. Delete payments first.`,
  workflow: `flowchart TD
    A[New bill] --> B{Type?}
    B -->|Regular| C[Select distributor]
    B -->|Quick| D[Enter walk-in details]
    B -->|Manual| E[Select distributor + enter amount]
    C --> F[Add line items with batch & expiry]
    D --> F
    F --> G[Save bill]
    E --> G
    G --> H[Stock added]
    G --> I[Balance tracked]
    I --> J{Paid?}
    J -->|Full| K[Status: Paid]
    J -->|Partial/None| L[Status: Unpaid]`,
  statuses: [
    { status: "Unpaid", meaning: "Bill has a remaining balance > 0", transitions: "Becomes Paid when balance reaches 0 through payments or credit notes" },
    { status: "Paid", meaning: "Bill balance is 0", transitions: "Becomes Unpaid if a payment is deleted" },
  ],
  commonErrors: [
    { error: "That bill number is already used in this shop", meaning: "Duplicate bill number", fix: "Check the bill number — it may already exist under a different distributor" },
    { error: "Choose a distributor for this bill", meaning: "No distributor selected for Regular/Manual", fix: "Select a distributor from the account picker" },
    { error: "This bill has payments attached", meaning: "Cannot edit or delete a bill that has payments", fix: "Delete the bill's payments first, then edit or delete the bill" },
    { error: "Some items are not allowed for this account", meaning: "The distributor has an allowed-items restriction", fix: "Remove the blocked items or update the account's allowed items" },
  ],
  relatedScreens: [
    { href: "/accounts", label: "Accounts", why: "Create distributor accounts before recording bills" },
    { href: "/items", label: "Items", why: "Items must exist before they can be added to bill lines" },
    { href: "/payments", label: "Payments", why: "Pay distributor bills" },
    { href: "/distributor-credit-notes", label: "Dist. Credit Notes", why: "Issue credit notes against bills for returns" },
    { href: "/stock", label: "Stock", why: "Bills add stock — check on-hand quantities here" },
  ],
};

export default help;
