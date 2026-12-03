# HissaabBook Web

The HissaabBook desktop app (WinForms + Microsoft Access) rebuilt as a multi-tenant
web app: **Next.js 16 App Router · React 19 · TypeScript · Tailwind v4 · Prisma · PostgreSQL**.

The original .NET solution in the repository root is left untouched; this is a rewrite, not a
mechanical port. Business rules and the data model are reused, the WinForms designer files are not.

## Status

| Module | State |
| --- | --- |
| Shop / user + session auth | done |
| Groups (items, customers, distributors) | done |
| Items | done |
| Accounts (customers / distributors) | done |
| Invoices, bills, payments | next |
| Reports, settings, users | not started |

## Getting started

```powershell
cd web
npm install
```

Create the database (any local PostgreSQL 14+ works):

```sql
CREATE DATABASE hissaabbook;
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
src/app/(app)          authenticated shell: dashboard, items, groups, accounts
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
  request with a 500: `duplicate_name`, `duplicate_code`, `not_found`, `bad_type`,
  `bad_domain`, `in_use`.

### Legacy mapping notes

- `Groups` + `GroupDetail` are kept: `Group.domain` is `ITEM | CUSTOMER | DISTRIBUTOR`, and
  `GroupDetail` remains polymorphic (`entityId` + `domain`).
- The old app always created `ALL ITEMS`, `ALL CUSTOMERS`, `ALL DISTRIBUTORS`; the seed does too.
- Legacy natural keys stay next to surrogate `cuid()` ids and are unique per shop
  (`Item @@unique([shopId, name])`, `Account @@unique([shopId, code])`).
- Money is `Decimal(18,2)`, percentages `Decimal(9,4)`, quantities `Decimal(18,3)`.

### Accounts (ported rules)

- Requirements match the old form: code, first name and last name. A blank code is generated
  as `C-0001` / `D-0001` per shop and type.
- A blank group falls back to `ALL CUSTOMERS` / `ALL DISTRIBUTORS`, exactly like the desktop app.
  A group from the wrong domain is ignored rather than trusted.
- One `Address` (polymorphic, `entityType` 1 = customer, 2 = distributor) and one
  `ContactCommunication` are stored per account. Deleting an account removes both, because
  the polymorphic link has no foreign key.
- Status keeps the legacy numbering: `1` Active, `2` Inactive, `3` Closed.
- Deleting an account with invoices or bills attached is refused, matching the legacy guard.
- Opening balances are **not** ported yet: the desktop app wrote a negative invoice (customers)
  or a bill (distributors) for the previous balance. That belongs with the invoices/bills module.

### Rendering

Cache Components are enabled. Every route reads the session cookie and the database per
request, so the authenticated segment and the login route opt out with `export const instant = false`.
When a route becomes cacheable, wrap the request-time parts in `<Suspense>` and drop that export.
