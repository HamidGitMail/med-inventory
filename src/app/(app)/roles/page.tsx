import Link from"next/link";
import { Trash2, Plus } from"lucide-react";

import { Badge } from"@/components/ui/badge";
import { buttonClasses } from"@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { InfiniteScrollArea } from"@/components/ui/scrollable-table";
import { ConfirmSubmit } from"@/components/ui/confirm-submit";
import { Flash } from"@/components/ui/flash";
import { AccessGridForm } from "./access-grid-form";
import { RoleForm } from "./role-forms";
import { requireSuperAdmin } from"@/lib/auth";
import { getRoleAccess, listModules, listRoles, listShops } from"@/lib/procedures";

import { deleteRole } from"./actions";

export const instant = false;

export default async function RolesPage({
 searchParams,
}: {
 searchParams: Promise<{ id?: string; shopId?: string; flash?: string; error?: string }>;
}) {
 const session = await requireSuperAdmin();
 const { id, flash, error, shopId: shopParam } = await searchParams;

 const [shops, modules] = await Promise.all([
 listShops(),
 listModules(),
 ]);
 const shopId = shops.find((shop) => shop.id === shopParam)?.id
 ?? shops.find((shop) => shop.id === session.shopId)?.id
 ?? shops[0]?.id
 ?? session.shopId;
 const shopName = shops.find((shop) => shop.id === shopId)?.name ??"Shop";

 const roles = await listRoles(shopId);

 const selectedRole = id ? roles.find((r) => r.id === id) : null;
 const roleAccess = selectedRole ? await getRoleAccess(selectedRole.id) : [];

 return (
 <div className="space-y-6">
 <div>
 <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Roles</h1>
 <p className="mt-1 text-sm text-[var(--text-muted)]">Manage roles and their module permissions for any shop.</p>
 </div>

 <Flash message={flash} />
 {error ? <p role="alert" className="rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{decodeURIComponent(error)}</p> : null}

 <Card data-guide="roles-shop-picker">
<CardHeader><CardTitle>Select shop</CardTitle></CardHeader>
<CardBody className="flex flex-wrap gap-2">
{shops.map((shop) => (
<Link
key={shop.id}
href={`/roles?shopId=${shop.id}`}
className={buttonClasses(shop.id === shopId ? "primary" : "outline", "px-3 py-2 text-xs")}
>
{shop.name}
</Link>
))}
{shops.length === 0 ? <p className="text-sm text-[var(--text-muted)]">No shops yet.</p> : null}
</CardBody>
</Card>

<div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
 {/* Role list + add form */}
 <div className="space-y-4 self-start sticky top-20 max-h-[calc(100vh-120px)] overflow-y-auto">
 <Card data-guide="roles-list">
 <CardHeader><CardTitle>{shopName} roles</CardTitle></CardHeader>
 <InfiniteScrollArea total={roles.length} className="divide-y divide-[var(--border)]">
 {roles.map((role) => (
 <div key={role.id} className="flex items-center justify-between px-5 py-3">
 <a href={`/roles?shopId=${shopId}&id=${role.id}`} className="min-w-0 flex-1 hover:underline">
 <p className="font-medium text-[var(--text)]">{role.name}</p>
 <p className="text-xs text-[var(--text-muted)]">{role.user_count} user{role.user_count === 1 ? "" : "s"}{role.description ? ` Â· ${role.description}` : ""}</p>
 </a>
 <div className="flex items-center gap-2">
 {role.is_system ? <Badge tone="slate">System</Badge> : (
 <form action={deleteRole.bind(null, role.id)}>
 <ConfirmSubmit ariaLabel={`Delete ${role.name}`} message="Delete this role?" className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></ConfirmSubmit>
 </form>
 )}
 </div>
 </div>
 ))}
 {roles.length === 0 ? <p className="px-5 py-4 text-sm text-[var(--text-muted)]">No roles yet.</p> : null}
 </InfiniteScrollArea>
 </Card>

 <Card>
 <CardHeader><CardTitle className="flex items-center gap-2"><Plus size={16} /> New role</CardTitle></CardHeader>
 <CardBody>
 <RoleForm shopId={shopId} />
 </CardBody>
 </Card>
 </div>

 {/* Access grid for selected role */}
 {selectedRole ? (
 <Card>
 <CardHeader>
 <CardTitle>Permissions for {selectedRole.name}</CardTitle>
 <p className="mt-1 text-sm text-[var(--text-muted)]">
 Toggle read, write and delete access for each module.
 </p>
 </CardHeader>
 <CardBody>
 <AccessGridForm
 key={selectedRole.id}
 roleId={selectedRole.id}
shopId={shopId}
 modules={modules}
 access={roleAccess}
 />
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


