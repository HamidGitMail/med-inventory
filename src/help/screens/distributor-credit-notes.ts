import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "distributor-credit-notes",
  title: "Distributor Credit Notes",
  purpose:
    "Record returns and price adjustments that reduce what you owe a distributor. Each note has returned-item lines, reduces your payable balance and appears in the distributor's statement.",
  permissions: "Requires DIST_CREDIT_NOTES read to view, write to create/edit, delete to remove.",
  fields: [
    { field: "Distributor", meaning: "Account receiving the credit", required: true, rules: "Must be a Distributor-type account", example: "ABC Pharma Ltd" },
    { field: "Note number", meaning: "Your credit note number", required: true, rules: "Entered manually — not auto-generated", example: "DCN-001" },
    { field: "Note date", meaning: "Date of the return or adjustment", required: true, rules: "Defaults to today", example: "2026-12-22" },
    { field: "Line items", meaning: "Returned products", required: true, rules: "Each: item, pack, qty, rate, discount %, GST %", example: "Amoxicillin × 50 @ Rs 3" },
  ],
  howItWorks: [
    "Filter by All, Unpaid or Paid. Search by note number or distributor.",
    "Click 'New distributor credit note'.",
    "Enter the note number, date and select the distributor.",
    "Add returned item lines.",
    "Save — the credit reduces what you owe the distributor.",
  ],
  businessRules:
    `Credit amount = sum of all line amounts.
The amount reduces the distributor's balance (what you owe them).
Appears in the distributor's statement as a credit entry.`,
  workflow: `flowchart TD
    A[New DCN] --> B[Select distributor]
    B --> C[Add returned items]
    C --> D[Save]
    D --> E[Distributor balance reduced]`,
  commonErrors: [
    { error: "Choose a distributor", meaning: "No distributor selected", fix: "Select a distributor from the picker" },
    { error: "Add at least one line", meaning: "No returned items", fix: "Add at least one item line" },
  ],
  relatedScreens: [
    { href: "/bills", label: "Bills", why: "Credit notes offset amounts owed from bills" },
    { href: "/accounts", label: "Accounts", why: "Distributor balance updated" },
    { href: "/payments", label: "Payments", why: "Pay remaining balance after credit" },
  ],
};

export default help;
