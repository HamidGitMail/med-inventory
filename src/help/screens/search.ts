import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "search",
  title: "Search",
  purpose: "Find accounts, items, invoices and bills across the shop from one search box. Results link directly to the matching record.",
  permissions: "Available to all logged-in users. Results are filtered by module access.",
  fields: [
    { field: "Search query", meaning: "Text to search for", required: true, rules: "At least 2 characters. Searches name, code, number, phone and barcode.", example: "Paracetamol" },
  ],
  howItWorks: [
    "Type at least 2 characters and submit.",
    "Results are grouped by Accounts, Items, Invoices and Bills with counts.",
    "Click a result to open the matching record for editing or viewing.",
    "The same search is available in the sidebar and top bar on every screen.",
    "Keyboard shortcut: Ctrl/Cmd + K opens the search bar.",
  ],
  businessRules:
    `Minimum query length: 2 characters. Shorter queries return no results.
Search covers: account names/codes, item names/barcodes, invoice numbers, bill numbers, and phone numbers.
Results respect module access — a user without INVOICES read access won't see invoice results.`,
  workflow: `flowchart TD
    A[Type query] --> B[Submit]
    B --> C[Grouped results]
    C --> D[Click to open record]`,
  commonErrors: [],
  relatedScreens: [
    { href: "/accounts", label: "Accounts", why: "Account results link here" },
    { href: "/items", label: "Items", why: "Item results link here" },
    { href: "/invoices", label: "Invoices", why: "Invoice results link here" },
    { href: "/bills", label: "Bills", why: "Bill results link here" },
  ],
};

export default help;
