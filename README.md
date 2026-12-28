# MedStock Web

The MedStock desktop app (WinForms + Microsoft Access) rebuilt as a multi-tenant
web app: **Next.js 16 App Router · React 19 · TypeScript · Tailwind v4 · Prisma · PostgreSQL**.

The original .NET solution in the repository root is left untouched; this is a rewrite, not a
mechanical port. Business rules and the data model are reused, the WinForms designer files are not.

## Status

| Module | State |
| --- | --- |
| Shop / user + session auth | done (roles, live user status, login throttle, remember name) |
| Groups (items, customers, distributors) | done |
| Items | done (barcode, reorder level) |
| Accounts (customers / distributors) | done (opening balance kept as retainer/credit advance) |
| Invoices (invoice, quick, manual, expense) | done (sales decrement stock; delete restores; stock/expiry guard) |
| Bills (bill, quick, manual) | done (batch required, stock adjust on edit, block edit when paid) |
| Payments (customer receipts / distributor payments) | done (source filter, overpayment/CN/retainer badges) |
| Credit notes (customer + distributor) | done (stock checks, credit guards, cash + retainer/credit split) |
| Retainers / credits | done (overpayment shows retainer portion only, CN entries labelled) |
| Expenses (codes & logs) | done |
| Stock & reconciliation | done (batch uppercase, history modal with mismatch warning) |
| Item history | done (purchases, sales, credit notes, reconciliation, batch filter, running balance) |
| History (Insights) | done (item / customer ledger / distributor ledger with running balance) |
| Day close | done (cash reconciliation, correct cash-in/cash-out figures) |
| Reports (summary, item sales, HSN, ageing, day book, P&L, valuation) | done (+ CSV export) |
| Settings (shop profile, users, global settings, logo, audit log) | done |
| Backup & restore · CSV import · global search | done |
| Password self-service · expiry / low-stock alerts | done |

## Getting started

```powershell
cd web
npm install
```

Create the database (any local PostgreSQL 14+ works):

```sql
CREATE DATABASE MedStock;
```

Copy `.env.example` to `.env` and set `DATABASE_URL` plus a real `AUTH_SECRET`
(`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).

Then create the schema and load the demo data:

```powershell
npm run db:migrate   # prisma migrate dev — creates the first migration
npm run db:seed      # demo shop, owner login, default groups, sample items
npm run dev
```

Sign in with **admin / admin123** (seeded). Change the password before deploying anywhere real.

### Useful scripts

| Script | What it does |
| --- | --- |
| `npm run db:generate` | Regenerate the Prisma client after schema edits |
| `npm run db:push` | Push the schema without creating a migration (prototyping) |
| `npm run db:migrate` | Create/apply a migration in development |
| `npm run db:deploy` | Apply migrations in production |
| `npm run db:seed` | Seed demo data (idempotent) |
| `npm run db:studio` | Browse data in Prisma Studio |
| `npm run db:reset` | Drop, recreate and reseed the database |

## Architecture

```
src/app/(app)          authenticated shell: dashboard, items, groups, accounts, invoices, bills, credit notes, history
src/app/login          login page + server action
src/components/ui      hand-built primitives (button, card, form controls, badge…)
src/proxy.ts           request gate: verifies the session cookie before rendering
src/lib/session-token.ts  JWT sign/verify shared by the proxy and the actions
src/lib/auth.ts        getSession / requireSession / createSession / destroySession
src/lib/db.ts          singleton Prisma client (raw SQL only)
src/lib/procedures.ts  typed wrappers around the hb_* database functions
src/lib/validation.ts  zod schemas + FormData helpers
prisma/schema.prisma   full 38-table model, ported from ShopTrack.mdb
prisma/seed.ts         demo tenant + legacy default groups
```

### Auth

`proxy.ts` only does an optimistic check: it verifies the JWT signature so signed-out
requests get a real redirect instead of an error shell. It is **not** the authorization
boundary — every page and server action calls `requireSession()` and scopes its queries by
`session.shopId`. The cookie is `httpOnly`, `sameSite=lax`, and `secure` in production.

### Tenancy

One PostgreSQL database holds every shop. Tenant tables carry `shopId`, and **every database
call passes `session.shopId` as `p_shop_id`** — see the `requireSession()` call at the top of
each page and server action. Never trust a client-supplied id on its own: rows are always
re-fetched with an id plus the shop id.

The legacy `Users` table stored both credentials and the shop profile. It is split into:

- `Shop` — the tenant (name, address, licence, GST fields, logo).
- `User` — a login belonging to a shop (`OWNER` / `ADMIN` / `STAFF`).

### Data access: stored procedures

All fetching, saving and deleting goes through PostgreSQL functions. `src/lib/procedures.ts`
is the only module that calls them; pages and server actions never write SQL.

- Functions live in the `*_stored_procedures` migration and are named `hb_*`.
- Every tenant-scoped function takes `p_shop_id` as its first argument, so tenancy is
  enforced inside the database, not just in TypeScript.
- Reads return `TABLE` rows. Writes return `jsonb` (`{"ok":true,"id":"…"}` or
  `{"ok":false,"code":"duplicate_name"}`), which the actions translate into field errors.
- New rows get their id from `gen_random_uuid()` and `updatedAt` is maintained in SQL;
  Prisma's `@updatedAt` only applies to Prisma Client writes.
- Prisma Client is used for `$queryRaw`, migrations and `prisma/seed.ts` only. The app
  contains no model queries (`prisma.item.findMany`, …).
- Adding a module means adding its functions in a **new** migration (never edit an applied
  one) and wrappers in `src/lib/procedures.ts`.
- Domain errors travel as `code` values, not exceptions, so a failed save never aborts the
  request with a 500: `duplicate_name`, `duplicate_code`, `duplicate_number`, `not_found`,
  `bad_type`, `bad_domain`, `in_use`, `account_required`, `no_items`, `insufficient_stock`,
  `batch_required`, `credit_used`.

### Legacy mapping notes

- `Groups` + `GroupDetail` are kept: `Group.domain` is `ITEM | CUSTOMER | DISTRIBUTOR`, and
  `GroupDetail` remains polymorphic (`entityId` + `domain`).
- The old app always created `ALL ITEMS`, `ALL CUSTOMERS`, `ALL DISTRIBUTORS`; the seed does too.
- Legacy natural keys stay next to surrogate `cuid()` ids and are unique per shop
  (`Item @@unique([shopId, name])`, `Account @@unique([shopId, code])`).
- Money is `Decimal(18,2)`, percentages `Decimal(9,4)`, quantities `Decimal(18,3)`.

### Accounts (ported rules)

- Requirements match the old form: code, first name and last name. A blank code is generated
  as `C-1000` / `D-1000` per shop and type (always uppercase).
- A blank group falls back to `ALL CUSTOMERS` / `ALL DISTRIBUTORS`, exactly like the desktop app.
  A group from the wrong domain is ignored rather than trusted.
- One `Address` (polymorphic, `entityType` 1 = customer, 2 = distributor) and one
  `ContactCommunication` are stored per account. Deleting an account removes both, because
  the polymorphic link has no foreign key.
- Status keeps the legacy numbering: `1` Active, `2` Inactive, `3` Closed.
- Deleting an account is refused when it has invoices, bills, receipts, credit notes, a held retainer/credit, or statement history.
- Opening balances are kept as an **advance**, not an unpaid document: a customer's opening balance becomes `retainerAvailable`, a distributor's becomes `creditAvailable`, and neither is counted in `Account.balance` (which is the sum of open documents only).

### Invoices (ported rules)

`invoiceType` keeps the legacy codes: `1` Invoice, `2` Quick, `3` Manual, `4` Expense.
The quick customer name is stored on `Invoice.client`.

- Line `amount = (qty − free) × rate`, where `rate` is the price **after** discount. Picking an
  item sets MRP and rate to the same value (a configured item discount lowers the rate).
- Editing the rate recalculates the discount % against MRP; editing the discount recalculates
  the rate (`src/lib/line-pricing.ts`, shared with bills).
- Line GST is `amount × vat%`, i.e. on the discounted amount. Line documents are saved with a
  discount of 0 so it is not taken off twice; the % shown is derived from MRP and rate. Manual
  documents keep their document-level markup and discount.
- `totalAmount` is the sum of line amounts; `invoiceAmount = total + GST − discount`.
- `balance = invoiceAmount − money received`. Receipts are written to `Payment`/`PaymentDetail`
  in the same transaction, so the Payments module can list them later.
- A balance of zero or less, or an Expense, is stored as `paid` with a zero balance.
- Invoice numbers come from `max(invoiceNumber) + 1` per shop.
- Editing an invoice replaces its line items and recalculates the balance from all receipts.
- Deleting an invoice removes its receipts and recalculates the account's `balance`
  (the sum of its open invoices and bills).
- Each line also carries batch, HSN, MRP, expiry, free quantity and total units; the compact
  web grid only exposes the fields needed to price a line, but the API preserves the rest.

### Bills (ported rules)

`billType` keeps the legacy codes: `1` Bill, `2` Quick, `3` Manual. The quick supplier name is
stored on `Bill.client`.

- A line bills only the paid quantity: `amount = (qty − free) × rate`.
- MRP, rate, discount and GST follow the invoice rules above. A default rate below MRP is
  kept and shows as the discount.
- A bill line's MRP is written to stock, so it is only filled from the item's default MRP. Without
  one, MRP stays blank and only the rate is filled; an MRP typed afterwards keeps that rate.
- `totalAmount` is the sum of line amounts; `billAmount = total + GST − discount`.
- `balance = billAmount − money paid`. A zero-or-less balance is stored as `paid` with a zero
  balance.
- Bill numbers come from `max(billNumber) + 1` per shop but stay editable; a duplicate number
  in the same shop is rejected.
- Batch is required for standard bills (`billType = 1`); the save returns `batch_required` with the item name if missing. Batch values are always uppercased.
- Editing a bill that has any payments is blocked — the user must revert payments first.
- "Amount paid now" writes a `BillPayment` + `BillPaymentDetail` in the same transaction, using
  the chosen payment method (cash by default; cheque, net banking or card), as do invoice receipts;
  editing a bill adds another receipt instead of rewriting history.
- Editing replaces the lines (line order survives through `BillDetail.sortOrder`). Deleting a
  bill removes its payment details, any payment left paying nothing, then recalculates the
  account balance.
- The account `balance` is the sum of open **invoices and bills** — an account can act as both
  a customer and a distributor.
- Store stock is updated by bills through `hb_item_stock_upsert/reduce`, and invoices decrement it; the `/stock` screen also supports manual reconciliation. A sale is blocked when stock is insufficient or an expired batch is chosen, unless the matching global setting allows it.

### Image import (1–2 photos)

The **New bill** form accepts up to 2 photos of a distributor bill or medicine strips/packs and pre-fills the bill number, date, distributor and medicine line items (item name, pack, batch, expiry, qty, MRP, rate, GST%) via `/api/bills/extract`. Each line is matched to a catalog item by exact barcode first, then by name; barcode digits are never entered as the item name, and unmatched barcodes are flagged for manual selection.

The **New item** form accepts up to 2 photos of a medicine strip/box and pre-fills the item name, pack, manufacturer, barcode and description via `/api/items/extract`, so you can create the item straight from the extracted details.

Photos can be taken with the live camera (**Take photo**) or uploaded (**Choose images** / drag-and-drop), up to 2 per form. They are downscaled in the browser and discarded after extraction — **no images are stored**. Always review extracted values before saving.

Set one of these free-tier keys in `.env` (see `.env.example`):

| Provider | Key | Default model | Free tier |
| --- | --- | --- | --- |
| Google AI Studio (default) | `GEMINI_API_KEY` | `gemini-3.5-flash-lite` | Free input/output tokens on the Free tier; paid tier is $0.30 / 1M input, $2.50 / 1M output |
| Groq | `GROQ_API_KEY` | `qwen/qwen3.8-27b` | 10 RPM / 100 RPD / 8K TPM, up to 3 images per request |
| Any OpenAI-compatible vision API | `VISION_API_KEY` + `VISION_BASE_URL` | `VISION_MODEL` | Depends on the provider |

Use `BILL_IMAGE_PROVIDER=gemini`, `groq`, or `openai-compatible` to force a provider; otherwise Gemini is preferred, then Groq, then the custom endpoint. If no key is configured, the UI explains how to add one.

### Rendering

Cache Components are enabled. Every route reads the session cookie and the database per
request, so the authenticated segment and the login route opt out with `export const instant = false`.
When a route becomes cacheable, wrap the request-time parts in `<Suspense>` and drop that export.


### Payments (ported rules)

- `Payment`/`PaymentDetail` record customer receipts; `BillPayment`/`BillPaymentDetail` record distributor payments.
- A payment is saved with an account, amount, method, date, memo/receipt and explicit allocations to that account's open documents.
- Allocations are validated against current open balances and cannot exceed the payment amount or a document's balance.
- Overpayments are split: the allocated portion pays the document, the excess goes to `retainerAvailable` (customer) or `creditAvailable` (distributor). The retainers/credits page shows only the excess portion, not the full payment.
- The payments list shows all transaction types (regular, overpayment, credit note, retainer apply/refund) with source badges and a type filter dropdown.
- `creditSource` tracks origin: `PAYMENT`, `OVERPAYMENT`, `CREDIT_NOTE`, `CREDIT_NOTE_REFUND`, `OPENING`.
- Saving recalculates affected invoice/bill paid/balance state and the account's open balance. Deleting a payment reverses its allocations, reopens documents, and removes its unused retainer/credit.

### Expenses (ported rules)

- `ExpenseCode` stores reusable expense heads with optional default rate/description.
- `ExpenseLog` stores dated expense entries: `amount = qty * rate + markup - discount`.
- Expense codes in use by logs cannot be deleted.

### Credit notes

- `CustomerCreditNote` / `DistributorCreditNote` with line items in `*Detail` tables.
- Distributor CN: stock goes **down** on save (returned to distributor), **up** on delete. Save checks stock sufficiency per batch and returns `insufficient_stock` if not enough.
- Customer CN: stock goes **up** on save (customer returned goods), **down** on delete. Delete checks stock sufficiency.
- Customer CN lines are limited to what the selected customer bought (`hb_customer_returnable_lines`): per item + batch, invoiced qty (free units included, expense invoices ignored) minus qty on their other credit notes; otherwise the save returns `exceeds_purchased`. Quick credit notes have no selected customer and are not limited.
- Cash refund creates a `Payment`/`BillPayment` row with `receiptNo = 'CN:{id}'`/`'DCN:{id}'`.
- Retainer/credit portion creates a separate row with `receiptNo = 'CN-RET:{id}'`/`'DCN-CR:{id}'` and `creditSource = 'CREDIT_NOTE'`, visible in the Retainers/Credits pages.
- Deleting a CN is blocked if the retainer/credit has been consumed (balance would go negative).
- Credit note movements appear in item history with types `Credit Note (Distributor)` and `Credit Note (Customer)`.

### Stock / reconciliation (ported rules)

- Saving a bill upserts `ItemStock` by resolved item name + batch (free-text item names create a catalogue item if missing). Editing a bill reverses old line stock before applying new lines; deleting a bill reverses its stock impact.
- Batch values are always stored in uppercase — enforced in all stock helper functions (`hb_item_stock_upsert`, `hb_item_stock_reduce`, `hb_item_stock_check`, `hb_stock_reconcile`) and in the UI inputs.
- `/stock` lists on-hand `ItemStock` and recent `StoreReconciliation` rows. Per-item history opens in a modal dialog with batch filter, running balance column, and mismatch warning when the running balance doesn't match current stock.
- Manual reconciliation sets new qty/units for an item+batch and writes a `StoreReconciliation` delta record.
- Item history (`hb_item_history`) includes purchases, sales, credit notes (both directions), and reconciliation entries, with optional batch filter parameter.

### History (Insights)

- Under Insights → History: three tabs for Item, Customer and Distributor history.
- **Item tab**: search by item name, shows all movements (same as stock history).
- **Customer tab**: select an account to see a full ledger — opening balance, invoices, payments and credit notes with running balance via window function.
- **Distributor tab**: same pattern with bills instead of invoices.
- All history timestamps use `createdAt` (full datetime) instead of business-date fields, so entries show actual creation time.

### Day close

- End-of-day cash reconciliation: shows cash received (customer payments), cash paid (distributor payments), expenses, and net cash.
- Cash figures include all real payment methods (cash, cheque, bank, card) but exclude retainer apply/refund (methods 2, 3) and credit note internal rows.
- The user enters counted cash; the system calculates variance.

### Reports and settings

- Reports provide summary totals for sales, purchases, payments and expenses, plus item sales, stock valuation, GST/HSN summary, customer/distributor ageing, day book and profit & loss. Every view exports to CSV.
- Settings saves shop profile fields, global preferences and the shop logo, and manages app users (role, active flag, password hash) through stored procedures.
- Owners can download a JSON backup of the shop's records and restore it; accounts and items can be imported from CSV; the audit log lists recent changes.
- Every signed-in user can change their own password from **My account**. The sidebar and mobile header offer global search across accounts, items, invoices and bills.


List screens (items, groups, accounts, invoices, bills) share `SplitWorkspace`, which offers
**Split**, **Table** and **Editor** layouts. The panels stay mounted while hidden, so
expanding either side never discards unsaved form input.
