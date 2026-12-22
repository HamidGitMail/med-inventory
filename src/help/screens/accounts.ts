import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "accounts",
  title: "Accounts",
  purpose:
    "Accounts represent the customers and distributors you trade with. Each account has a type (Customer or Distributor), identity and contact details, a running balance, and an optional list of allowed items that restricts which products can be billed to them.",
  permissions: "Requires ACCOUNTS read access to view, write access to create/edit, delete access to remove. Deleting is blocked when the account has invoices, bills, payments or credit notes.",
  fields: [
    { field: "Type", meaning: "Customer or Distributor", required: true, rules: "Controls which screens can use this account (Invoices vs Bills)", example: "Customer" },
    { field: "Code", meaning: "Short unique identifier for the account", required: false, rules: "Must be unique within the shop. Auto-generated if blank.", example: "CUST-001" },
    { field: "Salutation", meaning: "Title prefix", required: false, rules: "Mr, Mrs, Ms, Dr, etc.", example: "Mr" },
    { field: "First name", meaning: "Account display name", required: true, rules: "The primary name shown everywhere", example: "Hamid Pharma" },
    { field: "Parent", meaning: "Parent account for grouping", required: false, rules: "Links to another account in the shop", example: "Metro Group" },
    { field: "Group", meaning: "Account group for filtering/reporting", required: false, rules: "Must be a CUSTOMER or DISTRIBUTOR domain group", example: "Wholesale" },
    { field: "Status", meaning: "Active or Inactive", required: true, rules: "Inactive accounts cannot be used on new documents", example: "Active" },
    { field: "Phone / Mobile", meaning: "Contact numbers", required: false, rules: "Must be unique across all accounts in the shop (normalized comparison)", example: "9876543210" },
    { field: "Email", meaning: "Email address", required: false, rules: "Must be unique across all accounts (case-insensitive)", example: "shop@example.com" },
    { field: "Address / City / State / ZIP", meaning: "Postal address fields", required: false, rules: "Appear on printed statements and invoices", example: "123 Main St, Delhi" },
    { field: "Opening balance", meaning: "Balance carried forward from a previous system", required: false, rules: "Cannot be reduced below the amount already used as retainer or credit", example: "5000" },
    { field: "Credit days", meaning: "Payment terms in days", required: false, rules: "Used in ageing reports to flag overdue balances", example: "30" },
    { field: "GST/TIN", meaning: "Tax identification number", required: false, rules: "Printed on invoices and used in GSTR-1 exports", example: "27AABCU9603R1ZM" },
    { field: "License number", meaning: "Drug/trade license", required: false, rules: "Printed on documents if set", example: "DL-123456" },
  ],
  howItWorks: [
    "Filter by All, Customers or Distributors using the tab buttons.",
    "Search by code, name or group.",
    "Click 'New account' to open the create form, or click a row to edit.",
    "Fill in the type, name and status (required), then save. Other fields are optional.",
    "Duplicate phone numbers, mobile numbers and emails are rejected after normalization.",
    "Duplicate account codes are rejected.",
    "Use the Statement action to view the account's transaction history with opening balance, documents, payments and credit notes.",
    "Use the Allowed items action to restrict which items can be billed to this account.",
    "If Allowed items is empty (all items unticked), the account can be billed with any item.",
    "Deleting an account is blocked if it has invoices, bills, payments, credit notes, or a retainer/credit balance.",
  ],
  businessRules:
    `Account balance:
• Balance = Opening balance + document amounts (invoices for customers, bills for distributors) − payments received/made − credit note amounts.
• The balance shown in the accounts list is the net amount owed.

Opening balance:
• Cannot be reduced below the retainer or credit amount already used. If you try, the error "opening_in_use" is returned.
• To reduce the opening, first refund or apply the retainer/credit.

Allowed items:
• When you tick specific items for an account, only those items can appear on invoice or bill lines for that account.
• If nothing is ticked, all items are permitted (no restriction).
• The check runs server-side when saving an invoice or bill — blocked items are listed by name in the error.

Delete rules:
• Cannot delete if the account has invoices, bills, payments, or credit notes (error shows counts).
• Cannot delete if the account holds retainer or credit balance (error shows held amount).

Phone/email uniqueness:
• Phone numbers are normalized before comparison (stripped of spaces, dashes, +prefix).
• Email is compared case-insensitively.
• The check covers all accounts except the one being edited.`,
  workflow: `flowchart TD
    A[Create account] --> B{Type?}
    B -->|Customer| C[Use on Invoices & Payments]
    B -->|Distributor| D[Use on Bills & Payments]
    C --> E[Set allowed items]
    D --> E
    E --> F[Statement tracks balance]
    F --> G{Balance zero?}
    G -->|Yes| H[Can delete]
    G -->|No| I[Cannot delete]`,
  statuses: [
    { status: "Active", meaning: "Account can be used on new invoices, bills, payments", transitions: "Set to Inactive via edit form" },
    { status: "Inactive", meaning: "Account cannot be used on new documents but existing records remain", transitions: "Set to Active via edit form" },
  ],
  commonErrors: [
    { error: "That account code is already in use", meaning: "Another account has the same code", fix: "Choose a different code" },
    { error: "Another account already uses this phone number", meaning: "Phone or mobile matches another account after normalization", fix: "Check the number or leave it blank" },
    { error: "Another account already uses this email address", meaning: "Email matches another account (case-insensitive)", fix: "Use a different email or leave it blank" },
    { error: "Account has invoices/bills on record", meaning: "Cannot delete because the account has transaction history", fix: "The account must stay. Set it to Inactive if you no longer use it." },
    { error: "Account still holds retainer or credit", meaning: "Cannot delete until the balance is refunded or applied", fix: "Go to Retainers or Credits and refund the remaining balance first" },
    { error: "Opening cannot go below the retainer or credit already used", meaning: "You tried to reduce the opening balance below what's already been used", fix: "Refund or apply the retainer/credit first, then reduce the opening" },
  ],
  relatedScreens: [
    { href: "/invoices", label: "Invoices", why: "Customer accounts are selected when creating invoices" },
    { href: "/bills", label: "Bills", why: "Distributor accounts are selected when recording bills" },
    { href: "/payments", label: "Payments", why: "Payments are recorded against accounts" },
    { href: "/retainers", label: "Retainers", why: "Customer retainer balances" },
    { href: "/credits", label: "Credits", why: "Distributor credit balances" },
    { href: "/groups", label: "Groups", why: "Account groups for filtering" },
    { href: "/data-transfer", label: "Data Transfer", why: "Bulk import accounts from a spreadsheet" },
  ],
};

export default help;
