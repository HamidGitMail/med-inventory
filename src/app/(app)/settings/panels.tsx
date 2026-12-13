import { Download } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form-controls";
import { StatefulForm } from "@/components/ui/stateful-form";
import type { AuditRow } from "@/lib/procedures";
import { formatDate } from "@/lib/utils";

import { importAccounts, importItems, restoreBackup, uploadShopLogo } from "./actions";

const muted = "mt-1 text-sm text-slate-500";

export function BackupPanel({ canRestore }: { canRestore: boolean }) {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Back up this shop</CardTitle>
          <p className={muted}>
            Downloads every record of this shop as one JSON file: masters, stock, documents, payments,
            retainers, credits and settings. Users and the shop profile are not included.
          </p>
        </CardHeader>
        <CardBody>
          <a href="/api/backup" className={buttonClasses("primary")}>
            <Download size={16} /> Download backup
          </a>
        </CardBody>
      </Card>

      {canRestore ? (
        <Card>
          <CardHeader>
            <CardTitle>Restore from a backup</CardTitle>
            <p className={muted}>
              Replaces every record of this shop with the backup file. Download a fresh backup first.
              Owners only.
            </p>
          </CardHeader>
          <CardBody>
            <StatefulForm action={restoreBackup} className="space-y-4">
              <Field label="Backup file (.json)" htmlFor="backup">
                <Input id="backup" name="backup" type="file" accept="application/json,.json" required />
              </Field>
              <Field label="Type RESTORE to confirm" htmlFor="confirm">
                <Input id="confirm" name="confirm" autoComplete="off" required />
              </Field>
              <Button type="submit">Restore backup</Button>
            </StatefulForm>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}

const ITEM_TEMPLATE = "name,pack,location,manufacturer,description,group,barcode,reorder_level,batch,qty,units,mrp,exp_date\n";
const ACCOUNT_TEMPLATE = "type,code,first_name,last_name,middle_name,salutation,parent,group,phone,mobile,email,address1,city,state,zip,opening_balance,opening_date,credit_days,gstin,cst,licence,status,memo\n";

function TemplateDl({ name, content }: { name: string; content: string }) {
  const href = `data:text/csv;charset=utf-8,${encodeURIComponent(content)}`;
  return (
    <a href={href} download={name} className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400">
      Download template CSV
    </a>
  );
}

export function ImportPanel() {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Import items</CardTitle>
          <p className={muted}>
            Columns: name (required), pack, location, manufacturer, description, group (item group name),
            barcode, reorder_level, batch, qty, units, mrp, exp_date (YYYY-MM-DD). An existing item with the
            same name is updated. Quantities are added to the stock on hand.
          </p>
        </CardHeader>
        <CardBody className="space-y-4">
          <TemplateDl name="items-template.csv" content={ITEM_TEMPLATE} />
          <StatefulForm action={importItems} className="space-y-4">
            <Field label="CSV file" htmlFor="items-file">
              <Input id="items-file" name="file" type="file" accept=".csv,text/csv" required />
            </Field>
            <Button type="submit">Import items</Button>
          </StatefulForm>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Import accounts</CardTitle>
          <p className={muted}>
            Columns: type (CUSTOMER or DISTRIBUTOR), code, first_name, last_name, middle_name, salutation,
            parent, group, phone, mobile, email, address1, city, state, zip, opening_balance, opening_date,
            credit_days, gstin, cst, licence, status, memo. An existing account with the same code is updated.
          </p>
        </CardHeader>
        <CardBody className="space-y-4">
          <TemplateDl name="accounts-template.csv" content={ACCOUNT_TEMPLATE} />
          <StatefulForm action={importAccounts} className="space-y-4">
            <Field label="CSV file" htmlFor="accounts-file">
              <Input id="accounts-file" name="file" type="file" accept=".csv,text/csv" required />
            </Field>
            <Button type="submit">Import accounts</Button>
          </StatefulForm>
        </CardBody>
      </Card>
    </div>
  );
}

export function AuditPanel({ rows }: { rows: AuditRow[] }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Audit log</CardTitle>
        <p className={muted}>The latest 200 changes to this shop, newest first.</p>
      </CardHeader>
      {rows.length === 0 ? (
        <CardBody>
          <p className="py-6 text-center text-sm text-slate-500">No changes recorded yet.</p>
        </CardBody>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                <th className="px-5 py-3 font-semibold">When</th>
                <th className="px-3 py-3 font-semibold">User</th>
                <th className="px-3 py-3 font-semibold">Change</th>
                <th className="px-3 py-3 font-semibold">Record</th>
                <th className="px-5 py-3 font-semibold">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="whitespace-nowrap px-5 py-2.5 text-slate-600">
                    {formatDate(row.created_at)} {new Date(row.created_at).toISOString().slice(11, 16)}
                  </td>
                  <td className="px-3 py-2.5 text-slate-700">{row.user_name ?? "system"}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone="slate">{row.action}</Badge>
                  </td>
                  <td className="px-3 py-2.5 text-slate-600">{row.entity ?? "—"}</td>
                  <td className="px-5 py-2.5 text-slate-500">{row.summary ?? row.entity_id ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function AboutPanel({ role }: { role: string }) {
  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>About HissaabBook</CardTitle>
        <p className={muted}>Web edition of the HissaabBook desktop app, on Next.js and PostgreSQL.</p>
      </CardHeader>
      <CardBody className="space-y-3 text-sm text-slate-600">
        <p>Version 0.1.0. Your role on this shop: <strong className="text-slate-900">{role.toLowerCase()}</strong>.</p>
        <p>
          Owners manage users, backups and restores. Owners and admins delete records and manage settings,
          stock reconciliation and imports. Staff record sales, bills, payments and stock receipts.
        </p>
        <p>Every change is written to the audit log, and a user who is switched off is signed out at once.</p>
      </CardBody>
    </Card>
  );
}

export function ShopLogoForm({ hasLogo }: { hasLogo: boolean }) {
  return (
    <div className="mt-6 border-t border-slate-100 pt-6">
      <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Logo</p>
      <div className="flex flex-wrap items-center gap-6">
        {hasLogo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/api/shop-logo" alt="Shop logo" className="h-16 max-w-[180px] object-contain" />
        ) : (
          <p className="text-sm text-slate-500">No logo yet. It appears at the top of printed invoices and bills.</p>
        )}
        <StatefulForm action={uploadShopLogo} className="flex flex-wrap items-end gap-3">
          <Field label="PNG or JPEG, up to 1 MB" htmlFor="logo">
            <Input id="logo" name="logo" type="file" accept="image/png,image/jpeg" required />
          </Field>
          <Button type="submit">Save logo</Button>
        </StatefulForm>
      </div>
    </div>
  );
}
