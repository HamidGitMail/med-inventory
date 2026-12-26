import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "groups",
  title: "Groups",
  purpose:
    "Organise items, customers and distributors into named groups. Groups make filtering, reporting and management easier. Create groups here before assigning them on the Items or Accounts screens.",
  permissions: "Requires GROUPS read to view, write to create/edit, delete to remove.",
  fields: [
    { field: "Name", meaning: "Group display name", required: true, rules: "Must be unique within the same domain (ITEM, CUSTOMER or DISTRIBUTOR)", example: "Antibiotics" },
    { field: "Domain", meaning: "What the group applies to", required: true, rules: "ITEM, CUSTOMER or DISTRIBUTOR. Controls where the group is selectable.", example: "ITEM" },
    { field: "Description", meaning: "Notes about the group", required: false, rules: "Free text", example: "Antibiotic medications" },
  ],
  howItWorks: [
    "Click 'New group' to reset the form.",
    "Enter the group name, choose the domain (Item, Customer or Distributor) and optionally add a description.",
    "Save the group.",
    "The group appears in the list with its domain badge and member count.",
    "Click a group name or the pencil icon to edit it.",
    "Delete removes the group but leaves member records ungrouped.",
  ],
  businessRules:
    `Duplicate detection:
• Group names must be unique within the same domain.
• "Antibiotics" can exist as an ITEM group and a CUSTOMER group, but not two ITEM groups.

Deletion:
• Deleting a group does not delete the items or accounts in it — they become ungrouped.
• No special restrictions on deletion beyond the duplicate check.`,
  workflow: `flowchart TD
    A[Create group] --> B[Assign to items or accounts]
    B --> C[Filter and report by group]`,
  commonErrors: [
    { error: "A group with that name already exists for this type", meaning: "Duplicate name in the same domain", fix: "Use a different name or edit the existing group" },
  ],
  relatedScreens: [
    { href: "/items", label: "Items", why: "Assign ITEM groups to products" },
    { href: "/accounts", label: "Accounts", why: "Assign CUSTOMER/DISTRIBUTOR groups to accounts" },
  ],
};

export default help;
