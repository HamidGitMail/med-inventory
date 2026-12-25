import type { ScreenHelp } from "../types";

const help: ScreenHelp = {
  slug: "settings",
  title: "Settings",
  purpose:
    "Configure shop identity, billing defaults, backup/restore, audit log, and manage shop users. Settings are organised in tabs: Shop profile, Global settings, Labels, Change ID, Backup & restore, Audit log, About and Users.",
  permissions: "Requires SETTINGS read to view, write to modify. Backup restore requires delete access. Labels requires LABELS read to view and write to save. User management requires USERS module access.",
  fields: [
    { field: "Shop name", meaning: "Business name on documents", required: true, rules: "Appears on invoices, bills and statements", example: "Hamid Medical Store" },
    { field: "Greeting", meaning: "Dashboard welcome message", required: false, rules: "Shown on the dashboard hero card", example: "Welcome back" },
    { field: "Address / City / State / Phone / Email", meaning: "Shop contact details", required: false, rules: "Printed on documents", example: "123 Main St, Delhi" },
    { field: "GST/TIN / License / CST / State code", meaning: "Tax and license numbers", required: false, rules: "Printed on invoices and used in GSTR-1 exports", example: "27AABCU9603R1ZM" },
    { field: "Shop logo", meaning: "Logo on printed documents", required: false, rules: "PNG or JPEG, max 1 MB", example: "logo.png" },
    { field: "Currency", meaning: "Currency symbol used throughout", required: false, rules: "Global setting. Default: Rs", example: "Rs" },
    { field: "Default GST / Discount / Markup", meaning: "Pre-fill values for invoices and bills", required: false, rules: "Global settings. Applied as defaults on new documents.", example: "GST: 18%" },
    { field: "ExpiryAlertBefore", meaning: "Days before expiry to flag batches", required: false, rules: "Used for near-expiry alerts. Default: 30 days.", example: "30" },
    { field: "LowStockAlert", meaning: "Threshold for low-stock alerts", required: false, rules: "Items at or below this quantity are flagged. Default: 0 (disabled).", example: "5" },
    { field: "NegativeStock", meaning: "Allow selling more than in stock", required: false, rules: "0 = block, 1 = allow. Default: 0.", example: "0" },
    { field: "AllowExpiredSale", meaning: "Allow selling expired batches", required: false, rules: "0 = block, 1 = allow. Default: 0.", example: "0" },
    { field: "Labels: ITEM / CODE / MARKUP / MARKUPAMOUNT / HSNCODE", meaning: "Display text for Item, Batch, Markup, Markup Amount and HSN Code", required: false, rules: "Shop-specific. Changes wording only, not data.", example: "Medicine" },
    { field: "Change ID: Kind", meaning: "What to rename (account code, bill number, invoice number, item name)", required: true, rules: "Choose the entity type", example: "Invoice number" },
    { field: "Change ID: Old value", meaning: "Current ID to change", required: true, rules: "Must exist in the shop", example: "INV-001" },
    { field: "Change ID: New value", meaning: "Replacement ID", required: true, rules: "Must not be in use. Invoice numbers must be positive whole numbers.", example: "INV-100" },
    { field: "Backup confirm", meaning: "Type RESTORE to confirm restore", required: true, rules: "Must be exact text 'RESTORE'", example: "RESTORE" },
  ],
  howItWorks: [
    "Use the tabs to switch between settings sections.",
    "Shop profile: set business identity and contact info. Save updates the shop record.",
    "Shop logo: upload a PNG/JPEG image up to 1 MB.",
    "Global settings: configure currency, defaults, alerts and stock rules. Save updates all changed settings.",
    "Labels: enter the wording your shop uses (e.g. 'Product' instead of 'Item') and save.",
    "Change ID: select what to rename, enter old and new values. References are updated across the shop.",
    "Backup: download a full JSON backup, or restore one by uploading the file and typing RESTORE.",
    "Audit log: view the latest 200 changes made in the shop.",
    "Users tab: add shop users, assign roles, toggle active status.",
  ],
  businessRules:
    `Global settings control app-wide behaviour:
• Currency symbol appears on all monetary displays.
• Default GST/discount/markup pre-fill new document forms.
• ExpiryAlertBefore and LowStockAlert control dashboard and stock alerts.
• NegativeStock and AllowExpiredSale control invoice validation.

Change ID:
• Updates all references across invoices, bills, accounts, stock and items.
• Opening balance documents cannot be renamed.
• Invoice numbers must be positive whole numbers.
• Cannot change to an ID already in use.

Backup restore:
• Replaces ALL shop records. Take a fresh backup before restoring.
• Only users with delete access can restore.
• The backup must be from this shop (validated by shop ID).

User management:
• New users require a password (min 6 chars). Edit can leave password blank to keep current.
• Users are assigned a role (from Roles screen) for the shop.
• Duplicate login names within the same shop are rejected.
• Cannot delete the last user in a shop.
• Toggle active/inactive to enable or block sign-in.`,
  workflow: `flowchart TD
    A[Settings] --> B[Shop profile]
    A --> C[Global settings]
    A --> L[Labels]
    A --> D[Change ID]
    A --> E[Backup & restore]
    A --> F[Audit log]
    A --> G[Users]
    C --> H[Affects invoices, bills, alerts]
    E --> I{Restore?}
    I -->|Yes| J[Type RESTORE + upload]
    I -->|No| K[Download backup]`,
  commonErrors: [
    { error: "Settings could not be saved", meaning: "Server error saving shop profile", fix: "Try again. Check required fields." },
    { error: "The logo must be 1 MB or smaller", meaning: "Image file too large", fix: "Compress or resize the image" },
    { error: "The logo must be a PNG or JPEG image", meaning: "Wrong file format", fix: "Upload a .png or .jpg file" },
    { error: "That ID is already in use", meaning: "New Change ID value already exists", fix: "Choose a different new value" },
    { error: "Type RESTORE to confirm", meaning: "Restore confirmation not entered correctly", fix: "Type the exact text RESTORE in the confirm field" },
    { error: "That file is not a HissaabBook backup for this shop", meaning: "Backup file is for a different shop or corrupted", fix: "Use the correct backup file for this shop" },
    { error: "That user is already in this shop", meaning: "Duplicate login name", fix: "Use a different login name" },
  ],
  relatedScreens: [
    { href: "/items", label: "Items", why: "The ITEM label affects the Items screen heading and forms" },
    { href: "/roles", label: "Roles", why: "Create roles before assigning them to users" },
    { href: "/dashboard", label: "Dashboard", why: "Greeting and alert settings affect the dashboard" },
    { href: "/invoices", label: "Invoices", why: "NegativeStock and AllowExpiredSale affect invoices" },
  ],
};

export default help;
