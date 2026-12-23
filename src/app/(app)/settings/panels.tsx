import { Download } from"lucide-react";

import { Badge } from"@/components/ui/badge";
import { Button, buttonClasses } from"@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { Field, Input } from"@/components/ui/form-controls";
import { RestoreBackupForm, ShopLogoFormClient } from "./settings-forms";
import type { AuditRow } from"@/lib/procedures";
import { formatDateTime } from"@/lib/utils";

import { restoreBackup, uploadShopLogo } from"./actions";

const muted ="mt-1 text-sm text-[var(--text-muted)]";

export function BackupPanel({ canRestore }: { canRestore: boolean }) {
 return (
 <div className="grid gap-6 xl:grid-cols-2" data-guide="settings-backup">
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
 <RestoreBackupForm />
 </CardBody>
 </Card>
 ) : null}
 </div>
 );
}

export function AuditPanel({ rows }: { rows: AuditRow[] }) {
 return (
 <Card className="overflow-hidden" data-guide="settings-audit">
 <CardHeader>
 <CardTitle>Audit log</CardTitle>
 <p className={muted}>The latest 200 changes to this shop, newest first.</p>
 </CardHeader>
 {rows.length === 0 ? (
 <CardBody>
 <p className="py-6 text-center text-sm text-[var(--text-muted)]">No changes recorded yet.</p>
 </CardBody>
 ) : (
 <div className="max-h-[calc(100vh-280px)] overflow-y-auto overflow-x-auto">
 <table className="w-full text-sm">
 <thead className="sticky top-0 z-10">
 <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]">
 <th className="px-5 py-3 font-semibold">When</th>
 <th className="px-3 py-3 font-semibold">User</th>
 <th className="px-3 py-3 font-semibold">Action</th>
 <th className="px-3 py-3 font-semibold">Module</th>
 <th className="px-5 py-3 font-semibold">Detail</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-[var(--border)]">
 {rows.map((row) => {
 const parsed = parseAuditData(row.data);
 return (
 <tr key={row.id} className="group align-top">
 <td className="whitespace-nowrap px-5 py-2.5 text-[var(--text)]">
 {formatDateTime(row.created_at)}
 </td>
 <td className="px-3 py-2.5 text-[var(--text)]">{row.user_name ?? "system"}</td>
 <td className="px-3 py-2.5">
 <Badge tone={row.action === "delete" ? "rose" : row.action === "save" ? "emerald" : "slate"}>{row.action}</Badge>
 </td>
 <td className="px-3 py-2.5 text-[var(--text)]">{row.entity ?? "—"}</td>
 <td className="px-5 py-2.5">
 <p className="text-[var(--text-muted)]">{row.summary ?? row.entity_id ?? "—"}</p>
 {parsed && Array.isArray(parsed.changes) && parsed.changes.length > 0 && (
  <table className="mt-1.5 w-full text-xs">
  <thead><tr className="text-[var(--text-muted)]"><th className="pr-2 text-left font-medium">Field</th><th className="pr-2 text-left font-medium">Before</th><th className="text-left font-medium">After</th></tr></thead>
  <tbody>
  {(parsed.changes as { field: string; old: unknown; new: unknown }[]).map((c, i) => (
   <tr key={i}><td className="pr-2 text-[var(--text)]">{String(c.field)}</td><td className="pr-2 text-rose-500">{String(c.old ?? "")}</td><td className="text-emerald-600">{String(c.new ?? "")}</td></tr>
  ))}
  </tbody>
  </table>
 )}
 </td>
 </tr>
 );
 })}
 </tbody>
 </table>
 </div>
 )}
 </Card>
 );
}

function parseAuditData(data: unknown): Record<string, unknown> | null {
 if (!data) return null;
 if (typeof data === "object") return data as Record<string, unknown>;
 try { return JSON.parse(String(data)); } catch { return null; }
}

export function AboutPanel({ roleName }: { roleName: string }) {
 return (
 <Card className="max-w-2xl">
 <CardHeader>
 <CardTitle>About HissaabBook</CardTitle>
 <p className={muted}>Web edition of the HissaabBook desktop app, on Next.js and PostgreSQL.</p>
 </CardHeader>
 <CardBody className="space-y-3 text-sm text-[var(--text)]">
 <p>Version 0.1.0. Your role on this shop: <strong className="text-[var(--text)]">{roleName}</strong>.</p>
 <p>
 Permissions are managed per role. Each role can be given read, write or delete access to individual modules.
 Admins configure roles and assign them to users.
 </p>
 <p>Every change is written to the audit log, and a user who is switched off is signed out at once.</p>
 </CardBody>
 </Card>
 );
}

export function ShopLogoForm({ hasLogo }: { hasLogo: boolean }) {
 return (
 <div className="mt-6 border-t border-[var(--border)] pt-6" data-guide="settings-shop-logo">
 <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Logo</p>
 <div className="flex flex-wrap items-center gap-6">
 {hasLogo ? (
 // eslint-disable-next-line @next/next/no-img-element
 <img src="/api/shop-logo" alt="Shop logo" className="h-16 max-w-[180px] object-contain" />
 ) : (
 <p className="text-sm text-[var(--text-muted)]">No logo yet. It appears at the top of printed invoices and bills.</p>
 )}
 <ShopLogoFormClient />
 </div>
 </div>
 );
}
