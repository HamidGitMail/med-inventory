import { Trash2, Plus } from"lucide-react";

import { Badge } from"@/components/ui/badge";
import { Button } from"@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { ConfirmSubmit } from"@/components/ui/confirm-submit";
import { Flash } from"@/components/ui/flash";
import { Field, Input } from"@/components/ui/form-controls";
import { StatefulForm } from"@/components/ui/stateful-form";
import { requireAccess } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import { getRoleAccess, listModules, listRoles } from"@/lib/procedures";

import { deleteRole, saveAccessGrid, saveRole } from"./actions";

export const instant = false;

export default async function RolesPage({
 searchParams,
}: {
 searchParams: Promise<{ id?: string; flash?: string; error?: string }>;
}) {
 const session = await requireAccess(MODULE.ROLES, ACCESS.READ);
 const { id, flash, error } = await searchParams;

 const [roles, modules] = await Promise.all([
 listRoles(session.shopId),
 listModules(),
 ]);

 const selectedRole = id ? roles.find((r) => r.id === id) : null;
 const roleAccess = selectedRole ? await getRoleAccess(selectedRole.id) : [];
 const accessMap = new Map(roleAccess.map((r) => [r.module_name, r.access]));

 return (
 <div className="space-y-6">
 <div>
 <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Roles</h1>
 <p className="mt-1 text-sm text-[var(--text-muted)]">Manage roles and their module permissions for this shop.</p>
 </div>

 <Flash message={flash} />
 {error ? <p role="alert" className="rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{decodeURIComponent(error)}</p> : null}

 <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
 {/* Role list + add form */}
 <div className="space-y-4">
 <Card>
 <CardHeader><CardTitle>Shop roles</CardTitle></CardHeader>
 <div className="divide-y divide-[var(--border)]">
 {roles.map((role) => (
 <div key={role.id} className="flex items-center justify-between px-5 py-3">
 <a href={`/roles?id=${role.id}`} className="min-w-0 flex-1 hover:underline">
 <p className="font-medium text-[var(--text)]">{role.name}</p>
 <p className="text-xs text-[var(--text-muted)]">{role.user_count} user{role.user_count === 1 ? "" : "s"}{role.description ? ` · ${role.description}` : ""}</p>
 </a>
 <div className="flex items-center gap-2">
 {role.is_system ? <Badge tone="slate">System</Badge> : (
 <form action={deleteRole.bind(null, role.id)}>
 <ConfirmSubmit message="Delete this role?" className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></ConfirmSubmit>
 </form>
 )}
 </div>
 </div>
 ))}
 {roles.length === 0 ? <p className="px-5 py-4 text-sm text-[var(--text-muted)]">No roles yet.</p> : null}
 </div>
 </Card>

 <Card>
 <CardHeader><CardTitle className="flex items-center gap-2"><Plus size={16} /> New role</CardTitle></CardHeader>
 <CardBody>
 <StatefulForm action={saveRole} className="space-y-3">
 <Field label="Name" htmlFor="roleName"><Input id="roleName" name="name" required placeholder="e.g. Cashier" /></Field>
 <Field label="Description" htmlFor="roleDesc"><Input id="roleDesc" name="description" placeholder="Optional" /></Field>
 <Button type="submit">Create role</Button>
 </StatefulForm>
 </CardBody>
 </Card>
 </div>

 {/* Access grid for selected role */}
 {selectedRole ? (
 <Card>
 <CardHeader>
 <CardTitle>Permissions for {selectedRole.name}</CardTitle>
 <p className="mt-1 text-sm text-[var(--text-muted)]">
 {selectedRole.is_system ? "System roles have fixed permissions that cannot be changed." : "Toggle read, write and delete access for each module."}
 </p>
 </CardHeader>
 <CardBody>
 <form action={saveAccessGrid}>
 <input type="hidden" name="roleId" value={selectedRole.id} />
 <div className="overflow-x-auto">
 <table className="w-full text-sm">
 <thead>
 <tr className="border-b border-[var(--border)] text-left text-xs font-semibold text-[var(--text-muted)]">
 <th className="px-3 py-2">Module</th>
 <th className="px-3 py-2 text-center">Read</th>
 <th className="px-3 py-2 text-center">Write</th>
 <th className="px-3 py-2 text-center">Delete</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-[var(--border)]">
 {modules.map((mod) => {
 const a = accessMap.get(mod.name) ?? 0;
 return (
 <tr key={mod.id}>
 <td className="px-3 py-2 font-medium text-[var(--text)]">{mod.display_name}</td>
 <input type="hidden" name={`m__${mod.name}`} value="1" />
 {([["r__", 1], ["w__", 2], ["d__", 4]] as const).map(([prefix, bit]) => (
 <td key={bit} className="px-3 py-2 text-center">
 <input type="checkbox" name={`${prefix}${mod.name}`} className="rounded border-[var(--border)]" defaultChecked={(a & bit) === bit} disabled={selectedRole.is_system} />
 </td>
 ))}
 </tr>
 );
 })}
 </tbody>
 </table>
 </div>
 {!selectedRole.is_system ? (
 <div className="mt-4">
 <Button type="submit">Save permissions</Button>
 </div>
 ) : null}
 </form>
 </CardBody>
 </Card>
 ) : (
 <Card className="flex items-center justify-center p-12">
 <p className="text-sm text-[var(--text-muted)]">Select a role to view and edit its permissions.</p>
 </Card>
 )}
 </div>
 </div>
 );
}

