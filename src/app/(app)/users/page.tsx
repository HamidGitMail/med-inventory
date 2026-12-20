import Link from"next/link";
import { Pencil, ShieldCheck, UserPlus } from"lucide-react";

import { Badge } from"@/components/ui/badge";
import { Button } from"@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { Flash } from"@/components/ui/flash";
import { requireAccess } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import { getShop, listAllUsers, listRoles, listShops, listUserShops, listUsers } from"@/lib/procedures";
import { formatDate } from"@/lib/utils";

import { toggleUserActive } from"./actions";
import { UserForm, type EditableUser, type ShopOption } from"./user-form";

export const instant = false;

type DirectoryUser = {
  id: string;
  login_name: string;
  display_name: string | null;
  is_active: boolean;
  is_super_admin: boolean;
  created_at: Date;
};

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ flash?: string; error?: string; edit?: string }>;
}) {
  const session = await requireAccess(MODULE.USERS, ACCESS.READ);
  const { flash, error, edit } = await searchParams;

  const [shops, allUsers, shopUsers, currentShop] = await Promise.all([
    session.isSuperAdmin ? listShops() : Promise.resolve([]),
    session.isSuperAdmin ? listAllUsers() : Promise.resolve([]),
    session.isSuperAdmin ? Promise.resolve([]) : listUsers(session.shopId),
    session.isSuperAdmin ? Promise.resolve(null) : getShop(session.shopId),
  ]);

  const shopOptions: ShopOption[] = session.isSuperAdmin
    ? await Promise.all(shops.map(async (shop) => ({
      id: shop.id,
      name: shop.name,
      roles: (await listRoles(shop.id)).map((role) => ({ id: role.id, name: role.name })),
    })))
    : [{
      id: session.shopId,
      name: currentShop?.name ??"Your shop",
      roles: (await listRoles(session.shopId)).map((role) => ({ id: role.id, name: role.name })),
    }];

  const users: DirectoryUser[] = session.isSuperAdmin
    ? allUsers
    : shopUsers.map((user) => ({
      id: user.id,
      login_name: user.login_name,
      display_name: user.display_name,
      is_active: user.is_active,
      is_super_admin: user.is_super_admin,
      created_at: user.created_at,
    }));

  const assignments = await Promise.all(users.map((user) => listUserShops(user.id)));
  const rows = users.map((user, index) => ({ ...user, assignments: assignments[index] }));

  const editing = session.isSuperAdmin && edit ? rows.find((user) => user.id === edit) : null;
  const editableUser: EditableUser | undefined = editing ? {
    id: editing.id,
    login_name: editing.login_name,
    display_name: editing.display_name,
    is_active: editing.is_active,
    assignments: editing.assignments.map((a) => ({ shopId: a.shop_id, roleId: a.role_id })),
  } : undefined;

  return (
  <div className="space-y-6">
  <div>
  <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Users</h1>
  <p className="mt-1 text-sm text-[var(--text-muted)]">
  Create users and assign each of them to one or more shops with a role per shop.
  </p>
  </div>

  <Flash message={flash} />
  {error ? <p role="alert" className="rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{decodeURIComponent(error)}</p> : null}

  <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
  <Card className="overflow-hidden" data-guide="users-table">
  <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck size={16} /> User assignments</CardTitle></CardHeader>
  <div className="overflow-x-auto">
  <table className="w-full text-sm">
  <thead><tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]"><th className="px-5 py-3 font-semibold">User</th><th className="px-3 py-3 font-semibold">Shop / role</th><th className="px-3 py-3 font-semibold">Status</th><th className="px-3 py-3 font-semibold">Created</th>{session.isSuperAdmin ? <th className="px-3 py-3 font-semibold">Actions</th> : null}</tr></thead>
  <tbody className="divide-y divide-[var(--border)]">
  {rows.map((user) => (
  <tr key={user.id}>
  <td className="px-5 py-3">
  <p className="font-medium text-[var(--text)]">{user.display_name || user.login_name}</p>
  <p className="text-xs text-[var(--text-muted)]">{user.login_name}</p>
  {user.is_super_admin ? <Badge tone="violet" className="mt-1">Super admin</Badge> : null}
  </td>
  <td className="px-3 py-3">
  <div className="flex flex-wrap gap-1.5">
  {user.assignments.length === 0 ? <span className="text-xs text-[var(--text-muted)]">No shop assigned</span> : null}
  {user.assignments.map((assignment) => (
  <Badge key={assignment.shop_id} tone="sky">{assignment.shop_name} · {assignment.role_name}</Badge>
  ))}
  </div>
  </td>
  <td className="px-3 py-3">
  <form action={toggleUserActive.bind(null, user.id, !user.is_active)}>
  <button type="submit" title={user.is_active ?"Deactivate" :"Activate"}>
  <Badge tone={user.is_active ?"emerald" :"slate"} className="cursor-pointer">{user.is_active ?"Active" :"Inactive"}</Badge>
  </button>
  </form>
  </td>
  <td className="px-3 py-3 text-[var(--text-muted)]">{formatDate(user.created_at)}</td>
  {session.isSuperAdmin ? (
  <td className="px-3 py-3">
  <Link href={`/users?edit=${user.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-teal)] hover:underline">
  <Pencil size={13} /> Edit
  </Link>
  </td>
  ) : null}
  </tr>
  ))}
  {rows.length === 0 ? <tr><td colSpan={session.isSuperAdmin ? 5 : 4} className="px-5 py-6 text-center text-sm text-[var(--text-muted)]">No users yet.</td></tr> : null}
  </tbody>
  </table>
  </div>
  </Card>

  <Card className="h-fit" data-guide="users-form">
  <CardHeader>
  <CardTitle className="flex items-center gap-2">
  {editing ? <Pencil size={16} /> : <UserPlus size={16} />}
  {editing ? `Edit ${editing.login_name}` : "New user"}
  </CardTitle>
  {editing ? (
  <Link href="/users" className="text-xs font-semibold text-[var(--color-teal)] hover:underline">Cancel edit</Link>
  ) : null}
  </CardHeader>
  <CardBody>
  <UserForm key={editing?.id ?? "new"} shops={shopOptions} allowMultiple={session.isSuperAdmin} user={editableUser} />
  </CardBody>
  </Card>
  </div>
  </div>
  );
}
