import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "payments",
  title: "Payments",
  purpose:
    "Record money received from customers or paid to distributors. Each payment has an amount, method and date, and can be allocated to open invoices or bills. Unallocated amounts stay as unused balance. Refunds are routed through the retainer/credit system.",
  permissions: "Requires PAYMENTS read access to view, write to create, delete to remove. Deleting a payment reverses its allocations and reopens the affected documents.",
  fields: [
    { field: "Kind", meaning: "Customer receipt or Distributor payment", required: true, rules: "Controls which accounts and documents are shown", example: "Customer" },
    { field: "Account", meaning: "Customer or distributor receiving/making payment", required: true, rules: "Must match the selected kind", example: "Hamid Pharma" },
    { field: "Amount", meaning: "Total payment amount", required: true, rules: "Must be > 0", example: "5000" },
    { field: "Payment method", meaning: "Cash, Bank, or Refund", required: true, rules: "Method 3 (Refund) routes through retainer/credit instead of normal payment", example: "Cash" },
    { field: "Payment date", meaning: "Date of the transaction", required: true, rules: "Defaults to today", example: "2026-12-22" },
    { field: "Receipt number", meaning: "External reference", required: false, rules: "Max 50 chars", example: "REC-001" },
    { field: "Memo", meaning: "Internal note", required: false, rules: "Max 2000 chars", example: "Cheque #4567" },
    { field: "Allocations", meaning: "Amounts applied to open invoices or bills", required: false, rules: "Total allocated cannot exceed payment amount or individual document balances", example: "Invoice #101: Rs 3000, Invoice #102: Rs 2000" },
  ],
  howItWorks: [
    "Switch between Customer receipts and Distributor payments using the kind toggle.",
    "Search by account or receipt number, optionally filter by date.",
    "Click the form area to create a new payment.",
    "Select the account — the form loads their open invoices (customer) or bills (distributor).",
    "Enter the payment amount, method and date.",
    "In the allocations section, enter amounts against specific open documents.",
    "Anything not allocated stays as 'unused' and can be applied later via Retainers (customers) or Credits (distributors).",
    "Save records the payment and updates document balances.",
    "Deleting a payment reverses all allocations and reopens affected documents.",
  ],
  businessRules:
    `Allocation rules:
• Total allocated across all documents cannot exceed the payment amount (tolerance: 0.01 rounding).
• Each document allocation cannot exceed that document's open balance.
• If allocations are provided, each referenced document must still be open for this account.
• Unused amount = payment amount − total allocated.

Refund (method 3):
• Refund payments are routed through saveRetainer (customer) or saveCredit (distributor) with kind "REFUND".
• The refund reduces the available retainer/credit balance.

Delete:
• Deleting a payment reverses all its allocations: document balances are restored to their pre-payment state.
• Cannot delete if the payment created retainer/credit that has since been used (error: "credit_used").

Available balance:
• The payment form shows the account's available retainer (customer) or credit (distributor) balance.
• This balance comes from getAccountBalances.`,
  workflow: `flowchart TD
    A[New payment] --> B{Kind?}
    B -->|Customer| C[Select customer]
    B -->|Distributor| D[Select distributor]
    C --> E[Load open invoices]
    D --> F[Load open bills]
    E --> G[Enter amount & allocate]
    F --> G
    G --> H{Method?}
    H -->|Cash/Bank| I[Save payment]
    H -->|Refund| J[Save as retainer/credit refund]
    I --> K[Document balances updated]
    I --> L[Unused amount tracked]`,
  commonErrors: [
    { error: "Enter the amount received", meaning: "Payment amount is 0 or empty", fix: "Enter a positive amount" },
    { error: "Choose an account for this payment", meaning: "No account selected", fix: "Select a customer or distributor" },
    { error: "Allocations exceed the payment amount", meaning: "Total applied to documents is more than the payment", fix: "Reduce allocation amounts or increase the payment" },
    { error: "One of the selected documents is no longer open", meaning: "A document was paid by another payment in the meantime", fix: "Reload the page and select only open documents" },
    { error: "This payment's retainer or credit has already been used", meaning: "Cannot delete because the unused amount was applied to other documents", fix: "Reverse the retainer/credit applications first" },
  ],
  relatedScreens: [
    { href: "/invoices", label: "Invoices", why: "Customer receipts are allocated to open invoices" },
    { href: "/bills", label: "Bills", why: "Distributor payments are allocated to open bills" },
    { href: "/retainers", label: "Retainers", why: "Unused customer payments become retainer balance" },
    { href: "/credits", label: "Credits", why: "Unused distributor payments become credit balance" },
    { href: "/accounts", label: "Accounts", why: "Payment updates the account's running balance" },
  ],
};

export default help;
