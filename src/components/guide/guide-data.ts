export type GuideStep = {
  id: string;
  title: string;
  detail: string;
  /** Matches a data-guide="…" attribute on the page. */
  target?: string;
  /** Used by the global tour to move to the right screen first. */
  href?: string;
  tip?: string;
};

export type ScreenGuide = {
  label: string;
  summary: string;
  steps: GuideStep[];
};

const genericGuide: ScreenGuide = {
  label: "This screen",
  summary: "A quick look at what is on this page.",
  steps: [
  {
  id: "page",
  title: "Page contents",
  detail: "This page shows the information and actions available for this part of the app. Read the page heading first, then use the controls below it.",
  target: "page",
  },
  {
  id: "actions",
  title: "Actions",
  detail: "Buttons at the top of the page create, export or open records. Use the filters and search to narrow the list before acting on it.",
  target: "actions",
  },
  ],
};

export const screenGuides: Record<string, ScreenGuide> = {
  "/login": {
  label: "Sign in",
  summary: "Use your shop login to enter MedStock.",
  steps: [
  {
  id: "login-form",
  title: "Sign-in form",
  detail: "Enter your login name and password, then choose Sign in. The demo credentials shown on this page work when the seed data is installed.",
  target: "login-form",
  tip: "If you are sent back with an inactive-account message, ask the shop owner or a super admin to reactivate your login.",
  },
  {
  id: "login-help",
  title: "Help and demo access",
  detail: "This panel explains what the app does and shows the sample login when demo data is present. Multi-shop users may be sent to the shop picker after signing in.",
  target: "login-help",
  },
  ],
  },
  "/shop-picker": {
  label: "Choose a shop",
  summary: "Pick which shop you want to work in.",
  steps: [
  {
  id: "shop-picker-list",
  title: "Available shops",
  detail: "Each card shows a shop name, city and your role there. Click the shop you want to enter and the app will switch to that shop context.",
  target: "shop-picker-list",
  tip: "If you only have access to one shop, this screen is usually skipped automatically.",
  },
  ],
  },
  "/reports": {
  label: "Reports",
  summary: "Analyse sales, purchases, stock, tax and profitability for a chosen period.",
  steps: [
  {
  id: "reports-header",
  title: "Reports heading",
  detail: "This area confirms the page purpose: sales, purchases, analysis and tax summaries. Start here, then choose the report view and the date range you care about.",
  target: "reports-header",
  },
  {
  id: "reports-export-actions",
  title: "Export and print",
  detail: "Export the current report as CSV or Excel, or open a print-friendly view for PDF. The export follows the view, date range and filters currently selected.",
  target: "reports-export-actions",
  },
  {
  id: "reports-view-tabs",
  title: "Report views",
  detail: "Switch between Overview, Item sales, Stock valuation, GST/HSN, GSTR-1, Ageing, Day book, Profit & loss, Dead stock and Top margin. The chosen view controls which data loads and what can be exported.",
  target: "reports-view-tabs",
  },
  {
  id: "reports-range-presets",
  title: "Date presets",
  detail: "Use the quick ranges such as Today, This month or Last year to recalculate the report instantly. They update the URL so you can bookmark or share the same view.",
  target: "reports-range-presets",
  },
  {
  id: "reports-custom-range",
  title: "Custom date range",
  detail: "Pick exact From and To dates and apply them when a preset does not fit. GSTR-1 requires a date range before it can generate data.",
  target: "reports-custom-range",
  tip: "Reports only become meaningful after invoices, bills, payments and expenses have been recorded.",
  },
  ],
  },
  "/data-transfer": {
  label: "Data Transfer",
  summary: "Export shop data or import items and accounts from spreadsheets.",
  steps: [
  {
  id: "data-transfer-export",
  title: "Export data",
  detail: "Download Items, Accounts, Stock, Sales or Purchases as CSV or Excel. Use CSV for a simple export and Excel when you plan to edit the file before re-importing.",
  target: "data-transfer-export",
  },
  {
  id: "data-transfer-import",
  title: "Import data",
  detail: "Import Items or Accounts from a prepared spreadsheet. Imports run as background jobs and report imported and failed rows when finished.",
  target: "data-transfer-import",
  },
  {
  id: "import-entity-picker",
  title: "Choose what to import",
  detail: "Select Items or Accounts before downloading a template or uploading a file. Items are matched by name and accounts by code when updating existing rows.",
  target: "import-entity-picker",
  },
  {
  id: "import-template-download",
  title: "Download template",
  detail: "Always download the template for the selected entity and fill in its required columns. This avoids column-name mismatches when the file is uploaded.",
  target: "import-template-download",
  },
  {
  id: "import-upload-dropzone",
  title: "Upload a file",
  detail: "Drop or browse for an .xlsx or .csv file up to 25 MB. You can remove the selected file before starting the job.",
  target: "import-upload-dropzone",
  },
  {
  id: "import-start",
  title: "Start and track the import",
  detail: "Click Start import to queue the job, then watch the progress panel for success and error counts. Use Import another file once the run finishes.",
  target: "import-start",
  tip: "Recent import jobs stay listed so you can see what was uploaded earlier.",
  },
  ],
  },
  "/users": {
  label: "Users",
  summary: "Create users and assign them to shops with roles.",
  steps: [
  {
  id: "users-table",
  title: "User assignments",
  detail: "This table shows each user, their shop and role badges, active status and created date. Super admins also get Edit links here; the status toggle enables or blocks sign-in.",
  target: "users-table",
  },
  {
  id: "users-form",
  title: "New or edit user",
  detail: "Create a user with a login name, display name and password, or edit an existing one. On edit, leave the password blank to keep the current password.",
  target: "users-form",
  },
  {
  id: "user-assignments",
  title: "Shop and role assignment",
  detail: "Choose the shop first, then the role for that shop. Super admins can add multiple shop-role assignments for one user.",
  target: "user-assignments",
  tip: "Create roles on the Roles screen before assigning them here.",
  },
  ],
  },
  "/settings": {
  label: "Settings",
  summary: "Configure shop identity, billing defaults, backup and audit tools.",
  steps: [
  {
  id: "settings-tabs",
  title: "Settings tabs",
  detail: "Use the tabs to move between Shop profile, Global settings, Labels, Change ID, Backup & restore, Audit log, About and Users. Each tab loads only its own panel.",
  target: "settings-tabs",
  },
  {
  id: "settings-shop-profile",
  title: "Shop profile",
  detail: "Set the shop name, greeting, address, contact details, GST/TIN and state code. These values appear on printed invoices, bills and statements.",
  target: "settings-shop-profile",
  },
  {
  id: "settings-shop-logo",
  title: "Shop logo",
  detail: "Upload a PNG or JPEG logo of up to 1 MB and save it. The logo is shown at the top of printed documents.",
  target: "settings-shop-logo",
  },
  {
  id: "settings-global-form",
  title: "Global settings",
  detail: "Set currency, default GST/discount/markup, default quantities, expiry and low-stock alerts, negative-stock rules and print behaviour. These defaults are used throughout the app.",
  target: "settings-global-form",
  tip: "Set these before issuing invoices or relying on stock alerts.",
  },
  {
  id: "settings-labels",
  title: "Labels",
  detail: "Rename terms such as Item, Batch or Markup to match how your shop speaks. The saved wording is used across the app; this does not rename any data.",
  target: "settings-labels",
  },
  {
  id: "settings-change-id",
  title: "Change ID",
  detail: "Rename an account code, bill number, invoice number or item name and update its references. Use this only to fix typos; the new ID must be unused.",
  target: "settings-change-id",
  },
  {
  id: "settings-backup",
  title: "Backup and restore",
  detail: "Download a full shop backup as JSON, or restore one after typing RESTORE. Restore replaces shop records, so take a fresh backup first and only owners or users with delete access should use it.",
  target: "settings-backup",
  },
  {
  id: "settings-audit",
  title: "Audit log",
  detail: "Review the latest 200 changes made in the shop. Use it to see who changed or deleted a record and when.",
  target: "settings-audit",
  },
  ],
  },
  "/account": {
  label: "My account",
  summary: "Check your signed-in identity and change your password.",
  steps: [
  {
  id: "account-profile",
  title: "Signed-in details",
  detail: "This card shows your login name and role. Check it before changing your password so you know which account you are updating.",
  target: "account-profile",
  },
  {
  id: "account-password-form",
  title: "Change password",
  detail: "Enter your current password, then a new password of at least eight characters and confirm it. The change affects only your own login.",
  target: "account-password-form",
  },
  ],
  },
  "/admin": {
  label: "Shops",
  summary: "Super-admin screen to create shops, open a shop context and add other super admins.",
  steps: [
  {
  id: "admin-shops-table",
  title: "All shops",
  detail: "Every shop is listed with its city, user count and actions. Choose Open to work inside a shop, or Edit to load it into the edit form.",
  target: "admin-shops-table",
  },
  {
  id: "admin-shop-form",
  title: "New shop",
  detail: "Create a shop and its first owner login here. The owner password must be at least six characters.",
  target: "admin-shop-form",
  },
  {
  id: "admin-super-admin-form",
  title: "Add a super admin",
  detail: "Create another global super-admin login with full access to all shops. Use this only for trusted platform administrators.",
  target: "admin-super-admin-form",
  },
  ],
  },
  "/roles": {
  label: "Roles",
  summary: "Super-admin screen to define per-shop roles and module permissions.",
  steps: [
  {
  id: "roles-shop-picker",
  title: "Select a shop",
  detail: "Choose the shop whose roles you want to manage. The role list and permission grid are scoped to that shop.",
  target: "roles-shop-picker",
  },
  {
  id: "roles-list",
  title: "Roles list",
  detail: "See the roles in the selected shop, how many users have each one, and which are system roles. Select a role to edit its permissions or delete a non-system role.",
  target: "roles-list",
  },
  {
  id: "roles-create-form",
  title: "Create a role",
  detail: "Add a role name and optional description for the selected shop. After creating it, assign it to users and configure its access grid.",
  target: "roles-create-form",
  },
  {
  id: "roles-access-grid",
  title: "Permissions grid",
  detail: "Toggle Read, Write and Delete for each module, then save permissions. This determines what users with the role can see and do.",
  target: "roles-access-grid",
  tip: "Set up shops first, then roles, then users.",
  },
  ],
  },
  "/search": {
  label: "Search",
  summary: "Find accounts, items, invoices and bills across the shop.",
  steps: [
  {
  id: "search-form",
  title: "Search query",
  detail: "Type at least two characters of a name, code, number, phone or barcode and submit. Shorter queries do not return results.",
  target: "search-form",
  },
  {
  id: "search-results",
  title: "Grouped results",
  detail: "Matches are grouped by Accounts, Items, Invoices and Bills with counts. Click a result to open the matching record in its edit or view context.",
  target: "search-results",
  tip: "The same search is available in the sidebar and top bar on every screen.",
  },
  ],
  },
  "/dashboard": {
  label: "Dashboard",
  summary: "A live snapshot of your catalogue, sales, cash position and stock risks.",
  steps: [
  {
  id: "hero-quick-actions",
  title: "Daily snapshot and quick actions",
  detail: "The top card shows your greeting and the purpose of this screen: a live snapshot of catalogue, sales and cash. Use the quick links here to create an invoice, add an item or record a payment.",
  target: "dashboard-hero",
  tip: "The Expenses button also shows the current expense total.",
  },
  {
  id: "kpi-cards",
  title: "Key counts",
  detail: "These cards count Items, Groups, Accounts, Invoices, Bills and Payments in the current shop. Click any card to open that module and work on the records behind the number.",
  target: "dashboard-kpis",
  },
  {
  id: "stock-alerts",
  title: "Stock needing attention",
  detail: "This section lists expired batches, batches expiring soon and low-stock items. Each row shows the item and reason; use Review stock to open the Stock screen and act on them.",
  target: "dashboard-stock-alerts",
  },
  {
  id: "expiry-risk",
  title: "Expiry value at risk",
  detail: "This card summarises expired and near-expiry stock value using the ExpiryAlertBefore setting. It shows expired value, expiring-soon value and total at-risk MRP and cost so you can prioritise what to sell or write off.",
  target: "dashboard-expiry-risk",
  },
  {
  id: "sales-purchase-charts",
  title: "Trend charts",
  detail: "The charts area visualises recent sales and purchase activity. Use it to spot patterns before drilling into invoices, bills or other modules.",
  target: "dashboard-charts",
  },
  {
  id: "recent-items",
  title: "Recently updated items",
  detail: "This list shows the latest catalogue changes, including group status and last updated date. Use View all or Add an item to open the Items screen.",
  target: "dashboard-recent-items",
  },
  ],
  },
  "/items": {
  label: "Items",
  summary: "Manage the product catalogue and the default prices and taxes used when billing.",
  steps: [
  {
  id: "search-catalogue",
  title: "Find an item",
  detail: "Search by item name, group or maker. The list count and empty state reflect the current search so you can quickly locate the item to edit.",
  target: "items-search",
  },
  {
  id: "export-or-create",
  title: "Export or create",
  detail: "Use Export to download the items view, or New item to open a clean create form. Items must exist here before they can be selected on invoice or credit-note lines.",
  target: "items-actions",
  },
  {
  id: "items-table",
  title: "Catalogue table",
  detail: "The table shows Item, Pack, Group, Location and Updated date. Row actions open item history, default prices and taxes, edit or delete with confirmation.",
  target: "items-table",
  },
  {
  id: "default-prices",
  title: "Default prices and taxes",
  detail: "Opened from the percent action on an item, this panel saves batch-specific defaults: rate, MRP, bill discount/GST and invoice discount/markup. Saving the same batch updates it; a blank batch applies to all batches.",
  target: "items-defaults",
  tip: "This panel appears only while an item is selected for defaults.",
  },
  {
  id: "items-image-import",
  title: "Create from photos",
  detail: "Take or upload 1–2 photos of a medicine strip or box to fill the item name, pack, manufacturer, barcode and description automatically. Review the extracted values and warnings before clicking Add item; photos are not stored.",
  target: "items-image-import",
  },
  {
  id: "item-form",
  title: "Create or edit an item",
  detail: "Enter the Item name, then set Pack, Group, Manufacturer, Location, Barcode, Reorder level and Description. Save with Add item or Save changes; duplicate names and barcodes are rejected.",
  target: "items-form",
  },
  ],
  },
  "/groups": {
  label: "Groups",
  summary: "Organise items, customers and distributors into groups.",
  steps: [
  {
  id: "new-group-action",
  title: "Create a group",
  detail: "New group resets the editor on the right. Groups are selectable in item and account forms, so create them before assigning records to them.",
  target: "groups-actions",
  },
  {
  id: "groups-list",
  title: "Existing groups",
  detail: "The list shows the group name, its domain badge, member count and description. Click a name or the pencil to load it for editing.",
  target: "groups-list",
  },
  {
  id: "group-row-actions",
  title: "Edit or delete safely",
  detail: "Use the pencil to edit a group. Delete asks for confirmation and leaves member records in place, but ungrouped.",
  target: "groups-list",
  },
  {
  id: "group-form",
  title: "Group details",
  detail: "Choose the correct group domain and name, then save. This determines whether items, customers or distributors can be assigned to it elsewhere.",
  target: "groups-form",
  },
  ],
  },
  "/accounts": {
  label: "Accounts",
  summary: "Customers and distributors, their balances, statements and allowed items.",
  steps: [
  {
  id: "filter-by-type",
  title: "Filter account type",
  detail: "Use All, Customers or Distributors to narrow the list. The tab counts come from account totals and help you confirm which account type you are working with.",
  target: "accounts-filters",
  },
  {
  id: "search-accounts",
  title: "Search accounts",
  detail: "Search by code, name or group. The selected account type is preserved while searching so results stay within that tab.",
  target: "accounts-search",
  },
  {
  id: "export-or-create",
  title: "Export or add an account",
  detail: "Export downloads the accounts view; New account opens the create form. Accounts created here can then be used on invoices, payments and credit notes.",
  target: "accounts-actions",
  },
  {
  id: "accounts-table",
  title: "Balances and row actions",
  detail: "The table shows Code, Name, Group, Contact, Balance, Status and Updated. Row actions open Statement, Allowed items, Edit or Delete; deleting is blocked when the account has documents or history.",
  target: "accounts-table",
  },
  {
  id: "allowed-items-panel",
  title: "Allowed items",
  detail: "For a selected account, tick the items it may be billed with and save. Leaving everything unticked means the account can be billed with every item.",
  target: "accounts-allowed-items",
  },
  {
  id: "statement-panel",
  title: "Statement",
  detail: "The statement panel shows opening balance, current balance and retainer or credit available, followed by each document, payment and credit-note entry. Use Print to open the PDF-ready statement.",
  target: "accounts-statement",
  },
  {
  id: "account-form",
  title: "Account details",
  detail: "Save the account identity, contact, address and business fields. First name, last name and status are required; the account type controls default grouping and code generation.",
  target: "accounts-form",
  },
  ],
  },
  "/invoices": {
  label: "Invoices",
  summary: "Create sales invoices and track which ones are still unpaid.",
  steps: [
  {
  id: "status-filters",
  title: "Filter by status",
  detail: "Use All, Unpaid or Paid to narrow the list. The active filter is kept with search and date range, and the heading shows the count and total open balance.",
  target: "invoices-filters",
  },
  {
  id: "search-invoices",
  title: "Search invoices",
  detail: "Search by invoice number, account or memo. The current filter and date range stay applied while you search.",
  target: "invoices-search",
  },
  {
  id: "date-range",
  title: "Limit by date",
  detail: "Use the date range filter to show invoices in a specific period. Widen or clear the range if the list looks empty because of date limits.",
  target: "invoices-date-range",
  },
  {
  id: "export-and-new",
  title: "Export or start a new invoice",
  detail: "Export uses the current date range for the sales view. New invoice opens a fresh form and shows the next invoice number when you are creating.",
  target: "invoices-actions",
  },
  {
  id: "invoice-table",
  title: "Invoice list and actions",
  detail: "The table shows number, date, account, type, amount, balance and paid status. Row actions let you view line items, print, pay an unpaid invoice, edit or delete it.",
  target: "invoices-table",
  },
  {
  id: "invoices-voice-fill",
  title: "Fill from voice",
  detail: "Click 'Speak details' in the Create invoice form and say each field name and value — customer name, patient name, item name, qty, rate and discount — in English or Hindi. Phonetic spellings are matched; review and edit every filled field before saving.",
  target: "invoices-voice-fill",
  },
  {
  id: "invoices-profit-toggle",
  title: "Check profit before saving",
  detail: "Click 'Show profit' to toggle a live profit estimate per line and for the invoice. Profit uses revenue excluding GST minus the latest purchase rate for each item and batch. Any line or invoice below 5% profit is marked red and saving is stopped until the rate is raised.",
  target: "invoices-profit-toggle",
  },
  {
  id: "invoice-form",
  title: "Invoice details and lines",
  detail: "Choose Regular, Quick or Manual invoice type, then the customer, date and memo. Regular and Quick invoices use line items with item, batch, quantity, rate, discount and GST; the item picker offers only items with stock on hand. Manual invoices use amount, markup and discount instead.",
  target: "invoices-form",
  tip: "Stock batches and any allowed-item restrictions are applied from the loaded data.",
  },
  ],
  },
  "/credit-notes": {
  label: "Customer credit notes",
  summary: "Record returns and adjustments that reduce what a customer owes.",
  steps: [
  {
  id: "status-filters",
  title: "Filter credit notes",
  detail: "Use All, Unpaid or Paid to focus on open or settled credit notes. The filter stays applied while you search or change dates.",
  target: "credit-notes-filters",
  },
  {
  id: "search-notes",
  title: "Search notes and customers",
  detail: "Search by credit-note number or customer name. Hidden fields keep the current filter and date range in context.",
  target: "credit-notes-search",
  },
  {
  id: "date-range",
  title: "Narrow by date",
  detail: "Apply a date range to show notes from a specific period. The range is carried into searches and exports.",
  target: "credit-notes-date-range",
  },
  {
  id: "new-note-action",
  title: "Start a new credit note",
  detail: "New credit note opens a clean form. Saving it recalculates the customer balance; use row Edit to change an existing note.",
  target: "credit-notes-actions",
  },
  {
  id: "notes-table",
  title: "Review and manage notes",
  detail: "The table lists Note, Customer, Date, Amount and Status. Row actions let you print, edit or delete a note after confirming the balance change.",
  target: "credit-notes-table",
  },
  {
  id: "credit-note-form",
  title: "Note details and returned items",
  detail: "Choose a linked customer or use Quick credit note with a name and phone. Add returned item lines with quantity, rate, discount and GST, then save; the totals panel shows the resulting credit amount.",
  target: "credit-notes-form",
  },
  ],
  },
  "/bills": {
  label: "Bills",
  summary: "Record purchases from distributors and track what is still payable.",
  steps: [
  {
  id: "bills-filters",
  title: "Filter by status",
  detail: "Use All, Unpaid or Paid to narrow the bill list. The filter is preserved while searching or changing dates.",
  target: "bills-filters",
  },
  {
  id: "bills-search-date",
  title: "Search and date range",
  detail: "Search by bill number, distributor or memo, and optionally limit the list to a date range. Active filters also affect what is exported.",
  target: "bills-search-date",
  },
  {
  id: "bills-new",
  title: "Start a new bill",
  detail: "New bill opens a fresh form and shows the next bill number. Use Edit in the list to load an existing bill; Pay appears only for unpaid bills and preselects the distributor payment.",
  target: "bills-new",
  },
  {
  id: "bills-list",
  title: "Bills list and actions",
  detail: "The table shows number, date, distributor, type, amount, balance and status. Row actions view line items, print, pay, edit or delete a bill after confirmation.",
  target: "bills-list",
  },
  {
  id: "bills-voice-fill",
  title: "Fill from voice",
  detail: "Click 'Speak details' in the Create bill form and say each field name and value — distributor, bill number, date, item name, qty, rate, batch, expiry, MRP, GST and free — in English or Hindi. Phonetic spellings are matched; review and edit every filled field before saving.",
  target: "bills-voice-fill",
  },
  {
  id: "bills-image-import",
  title: "Import from bill images",
  detail: "Take or upload 1–2 photos of the distributor bill or medicine strips to auto-fill bill number, date, distributor and medicine lines. Review the extracted values and warnings before saving.",
  target: "bills-image-import",
  },
  {
  id: "bills-form-details",
  title: "Bill details",
  detail: "Choose Regular, Quick or Manual bill type first. Regular needs a distributor, Quick posts to the built-in QuickBill contact, and Manual records an amount without line items or stock changes.",
  target: "bills-form-details",
  },
  {
  id: "bills-line-items",
  title: "Line items or manual amount",
  detail: "For Regular and Quick bills, add lines with item, batch, quantity, expiry, MRP, rate, discount and GST. For Manual bills, enter the bill amount with optional markup and discount instead.",
  target: "bills-line-items",
  },
  {
  id: "bills-totals-save",
  title: "Totals and save",
  detail: "Review subtotal, GST, discount, bill amount and balance due. Enter Amount paid now and an optional memo, then save; editing adds a new payment while older receipts remain.",
  target: "bills-totals-save",
  },
  ],
  },
  "/distributor-credit-notes": {
  label: "Distributor credit notes",
  summary: "Record returns and adjustments that reduce what you owe a distributor.",
  steps: [
  {
  id: "dcn-filters-search",
  title: "Filter and find notes",
  detail: "Filter by All, Unpaid or Paid and search by note or distributor. The date range and query stay in the URL so you can return to the same view.",
  target: "dcn-filters-search",
  },
  {
  id: "dcn-new",
  title: "New credit note",
  detail: "New distributor credit note clears the editor. Use row Edit to load a note, Print for the printable copy, or Delete after confirming the balance change.",
  target: "dcn-new",
  },
  {
  id: "dcn-list",
  title: "Credit notes list",
  detail: "The table shows DCN number, distributor, date, amount and settled or open status. Use the row actions to print, edit or delete a note.",
  target: "dcn-list",
  },
  {
  id: "dcn-form-details",
  title: "Note details",
  detail: "Enter the distributor note number and date, then select the distributor. The heading shows whether you are creating or editing, and Cancel returns to a clean form.",
  target: "dcn-form-details",
  },
  {
  id: "dcn-lines-totals",
  title: "Returned items and totals",
  detail: "Add returned item lines with item, pack, quantity, rate, discount and GST. Check subtotal, GST, discount and credit-note amount, then save to reduce the distributor balance.",
  target: "dcn-lines-totals",
  },
  ],
  },
  "/stock": {
  label: "Stock",
  summary: "View on-hand stock, movement history and manual reconciliations.",
  steps: [
  {
  id: "stock-search",
  title: "Search stock",
  detail: "Search by item or batch. The query filters the on-hand list and the recent reconciliations shown below it.",
  target: "stock-search",
  },
  {
  id: "stock-onhand",
  title: "On-hand stock",
  detail: "This table shows item and pack, batch, quantity, units, expiry with days left, and MRP. Click an item name to open its movement history.",
  target: "stock-onhand",
  },
  {
  id: "stock-movements-reconcile",
  title: "Movements and reconciliations",
  detail: "When an item history is open, the Movements card shows dated purchase and sale lines, batch, signed quantity and amount. Recent reconciliations list earlier manual adjustments.",
  target: "stock-movements-reconcile",
  },
  {
  id: "stock-returnable",
  title: "Near-expiry returnable stock",
  detail: "This section appears when stock expires within 180 days and has a known last distributor. Review item, batch, quantity, value, expiry and distributor to plan returns.",
  target: "stock-returnable",
  },
  {
  id: "stock-reconcile-form",
  title: "Reconcile stock",
  detail: "Select an item, optional batch and the new quantity. Units are calculated from the item pack when possible; submit to record the manual adjustment with an audit trail.",
  target: "stock-reconcile-form",
  tip: "Stock is added by saving bills. Reconcile after bills and a physical count when the system quantity differs.",
  },
  ],
  },
  "/payments": {
  label: "Payments",
  summary: "Receive customer money or pay distributors and allocate it to open documents.",
  steps: [
  {
  id: "payments-kind-switch",
  title: "Choose payment side",
  detail: "Switch between Customer receipts and Distributor payments. The list, account picker and available documents all follow the selected kind.",
  target: "payments-kind-switch",
  },
  {
  id: "payments-search-date",
  title: "Search and date range",
  detail: "Search by account or receipt number and optionally narrow by date. Retainer and credit-balance transactions are handled in Retainers and Credits instead.",
  target: "payments-search-date",
  },
  {
  id: "payments-list",
  title: "Payments list",
  detail: "The table shows date, account, method, amount and unused amount. View opens allocated documents; Delete reverses allocations and reopens affected documents after confirmation.",
  target: "payments-list",
  },
  {
  id: "payments-form-account",
  title: "Payment details",
  detail: "Pick the customer or distributor, amount, date, method and optional receipt number or memo. You can split the payment across methods if needed.",
  target: "payments-form-account",
  tip: "Use the Pay link on a bill or invoice to preselect the account and document.",
  },
  {
  id: "payments-allocations",
  title: "Apply to open documents",
  detail: "Enter an Apply amount against open invoices or bills. Anything left unapplied stays unused; use Retainers or Credits for balance held for later.",
  target: "payments-allocations",
  },
  {
  id: "payments-totals-save",
  title: "Totals and save",
  detail: "Check Allocated and Unallocated totals before saving. Save records the payment and its allocations.",
  target: "payments-totals-save",
  },
  ],
  },
  "/retainers": {
  label: "Customer retainers",
  summary: "Track customer retainer balances separately from normal receipts.",
  steps: [
  {
  id: "retainers-search-date",
  title: "Search and summary",
  detail: "Search by customer or reference and filter by date. The summary shows credited, debited and net retainer effect for the listed transactions.",
  target: "retainers-search-date",
  },
  {
  id: "retainers-list",
  title: "Retainer transactions",
  detail: "Rows show date, customer, type, amount, applied amount, balance effect and reference. Opening rows link to the account; other rows can be deleted with reversal.",
  target: "retainers-list",
  },
  {
  id: "retainers-form-type-account",
  title: "Transaction type and customer",
  detail: "Choose Receive retainer, Apply retainer to invoices or Refund retainer, then select the customer. The form loads available balance and open invoices.",
  target: "retainers-form-type-account",
  },
  {
  id: "retainers-apply-docs",
  title: "Apply to invoices",
  detail: "For Receive or Apply, allocate amounts to open invoices; Apply requires allocations. Refund does not allocate to invoices and simply reduces available balance.",
  target: "retainers-apply-docs",
  },
  {
  id: "retainers-save",
  title: "Balance effect and save",
  detail: "Review amount, applied amount and balance effect before saving. Apply and Refund cannot exceed the available retainer balance.",
  target: "retainers-save",
  },
  ],
  },
  "/credits": {
  label: "Distributor credits",
  summary: "Track distributor credit balances separately from normal payments.",
  steps: [
  {
  id: "credits-search-date",
  title: "Search and summary",
  detail: "Search by distributor or reference and filter by date. The summary shows credited, debited and net credit effect for the listed transactions.",
  target: "credits-search-date",
  },
  {
  id: "credits-list",
  title: "Credit transactions",
  detail: "Rows show date, distributor, type, amount, applied amount, balance effect and reference. Opening rows link to the account; other rows can be deleted with reversal.",
  target: "credits-list",
  },
  {
  id: "credits-form-type-account",
  title: "Transaction type and distributor",
  detail: "Choose Receive credit, Apply credit to bills or Refund credit, then select the distributor. The form loads available balance and open bills.",
  target: "credits-form-type-account",
  },
  {
  id: "credits-apply-docs",
  title: "Apply to bills",
  detail: "For Receive or Apply, allocate amounts to open bills; Apply requires allocations. Refund does not allocate to bills and simply reduces available credit.",
  target: "credits-apply-docs",
  },
  {
  id: "credits-save",
  title: "Balance effect and save",
  detail: "Review amount, applied amount and balance effect before saving. Apply and Refund cannot exceed the available distributor credit balance.",
  target: "credits-save",
  },
  ],
  },
  "/expenses": {
  label: "Expenses",
  summary: "Define expense categories and log daily expense entries.",
  steps: [
  {
  id: "expenses-tabs",
  title: "Logs and codes",
  detail: "Switch between Expense logs for daily entries and Expense codes for reusable definitions. The list and editor on the right change with the active tab.",
  target: "expenses-tabs",
  },
  {
  id: "expenses-search",
  title: "Search",
  detail: "Search within the active tab, either codes or logs. The current tab is submitted with the search so you stay where you were.",
  target: "expenses-search",
  },
  {
  id: "expenses-list",
  title: "Codes and logs list",
  detail: "Expense codes show the expense name, rate and actions. Logs show date, expense, amount and actions, with the total of listed logs in the header.",
  target: "expenses-list",
  },
  {
  id: "expenses-log-form",
  title: "Log an expense",
  detail: "In Expense logs, choose a code, date, method, amount and optional description. Selecting a code can fill the amount when it is empty.",
  target: "expenses-log-form",
  },
  {
  id: "expenses-code-form",
  title: "Define an expense code",
  detail: "In Expense codes, enter the expense name, default rate and optional description. Saved codes become selectable in the expense log form.",
  target: "expenses-code-form",
  },
  ],
  },
  "/day-close": {
  label: "Day close",
  summary: "Compare counted cash with the system cash for a chosen day.",
  steps: [
  {
  id: "dayclose-date",
  title: "Select the date",
  detail: "Pick a date and click View to load that day's closure summary. The page defaults to today when no valid date is supplied.",
  target: "dayclose-date",
  },
  {
  id: "dayclose-summary",
  title: "System cash summary",
  detail: "Review cash received, cash paid, expenses and net system cash for the selected date. These figures drive the expected cash total.",
  target: "dayclose-summary",
  },
  {
  id: "dayclose-form",
  title: "Count and close the day",
  detail: "Enter counted cash in the drawer and an optional note, then Close day or Update closing. The form stores system cash, counted cash and variance.",
  target: "dayclose-form",
  tip: "Log payments and expenses first so the system cash figure is complete.",
  },
  ],
  },
};

export function guideForPath(pathname: string): ScreenGuide {
  if (screenGuides[pathname]) return screenGuides[pathname];
  const root = `/${pathname.split("/").filter(Boolean)[0] ?? ""}`;
  return screenGuides[root] ?? genericGuide;
}

export const globalTour: GuideStep[] = [
  {
  id: "start-dashboard",
  title: "Start on the dashboard",
  detail: "The dashboard is your home base. Check the KPI cards for what exists in the shop, then use the quick actions to jump straight into the work you need to do.",
  target: "dashboard-hero",
  href: "/dashboard",
  tip: "The stock alert card here is your early warning for expired, expiring and low-stock batches.",
  },
  {
  id: "set-defaults",
  title: "Set your shop defaults",
  detail: "Open Settings and save the global defaults before entering transactions: currency, billing rules, stock alerts and print options. These values are used across invoices, bills and stock alerts.",
  target: "settings-global-form",
  href: "/settings",
  tip: "Do this once, or whenever your billing or alert rules change.",
  },
  {
  id: "make-groups",
  title: "Organise with groups",
  detail: "Create groups for your item categories and for customer or distributor categories. Groups make the item and account lists easier to filter and report on.",
  target: "groups-list",
  href: "/groups",
  },
  {
  id: "add-items",
  title: "Add the items you sell",
  detail: "On the Items screen, create each product with its pack, group, location and default prices or taxes. You cannot add line items to an invoice until the item exists here.",
  target: "items-form",
  href: "/items",
  tip: "Use the Default prices & taxes panel to save reusable rates for an item.",
  },
  {
  id: "add-accounts",
  title: "Add customers and distributors",
  detail: "Accounts are the people and businesses you trade with. Mark each one as a customer or distributor, add contact details, and optionally restrict which items they can buy.",
  target: "accounts-form",
  href: "/accounts",
  },
  {
  id: "make-invoice",
  title: "Create a sales invoice",
  detail: "Pick a customer, choose the invoice type and date, then add line items from your catalogue. The form calculates totals, tax and discount; the amount paid is tracked as the balance on the invoice list.",
  target: "invoices-form",
  href: "/invoices",
  tip: "Use the Unpaid filter to see what still needs collection.",
  },
  {
  id: "collect-payment",
  title: "Receive a payment",
  detail: "Record customer money on the Payments screen. Choose the customer receipt kind, select the account and allocate the amount to the open invoice so the invoice balance drops.",
  target: "payments-form-account",
  href: "/payments",
  },
  {
  id: "customer-return",
  title: "Issue a customer credit note",
  detail: "When a customer returns goods or needs an adjustment, create a credit note. It reduces what the customer owes and appears in their statement and reports.",
  target: "credit-notes-form",
  href: "/credit-notes",
  },
  {
  id: "record-bill",
  title: "Record a purchase bill",
  detail: "Bills capture stock you buy from distributors. Enter the distributor, bill number and line items, then save; stock and the payable balance are updated automatically.",
  target: "bills-form-details",
  href: "/bills",
  },
  {
  id: "pay-distributor",
  title: "Pay a distributor",
  detail: "Switch the Payments screen to distributor payments and allocate money to an open bill. This works just like customer receipts, but reduces what you owe.",
  target: "payments-kind-switch",
  href: "/payments",
  },
  {
  id: "distributor-return",
  title: "Handle a distributor return",
  detail: "A distributor credit note reduces the amount you owe after a return or price adjustment. Create it from the Dist. credit notes screen and it will appear in the distributor statement.",
  target: "dcn-form-details",
  href: "/distributor-credit-notes",
  },
  {
  id: "check-stock",
  title: "Check and reconcile stock",
  detail: "Review on-hand quantities, expiry dates and low-stock flags. If the physical count differs from the system, use Reconcile stock to record the adjustment with an audit trail.",
  target: "stock-onhand",
  href: "/stock",
  },
  {
  id: "log-expenses",
  title: "Log expenses",
  detail: "Create expense codes for categories such as rent or transport, then record the individual expense logs. Expense totals feed the dashboard and profit & loss report.",
  target: "expenses-log-form",
  href: "/expenses",
  },
  {
  id: "close-day",
  title: "Close the day",
  detail: "At the end of the day, count physical cash and save the day closure. The screen shows the system cash so you can see the variance and leave a note explaining it.",
  target: "dayclose-form",
  href: "/day-close",
  },
  {
  id: "review-reports",
  title: "Review reports",
  detail: "Use the Reports screen to analyse sales, purchases, stock valuation, GST, ageing, day book and profit & loss. Switch views and date ranges, then export or print what you need.",
  target: "reports-view-tabs",
  href: "/reports",
  },
  {
  id: "move-data",
  title: "Import or export data",
  detail: "Data Transfer exports your lists and transactions, and imports items or accounts from a template. Always download the template first and review the job result after uploading.",
  target: "data-transfer-import",
  href: "/data-transfer",
  },
  {
  id: "manage-users",
  title: "Manage users and permissions",
  detail: "If you administer the shop, add users on the Users screen and set their role. Super admins can also define roles and their read/write/delete access on the Roles screen.",
  target: "users-form",
  href: "/users",
  tip: "If you do not administer the shop, you can skip this step.",
  },
  {
  id: "find-anything",
  title: "Find anything quickly",
  detail: "Use the search bar in the top bar or sidebar to find accounts, items, invoices and bills. Search results link directly to the matching record for editing.",
  target: "search-form",
  href: "/search",
  tip: "You can also press Ctrl/Cmd + K, then Ctrl/Cmd + / to see all keyboard shortcuts.",
  },
];
