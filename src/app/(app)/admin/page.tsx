import Link from "next/link";
import { Building2, CreditCard, Pencil, ShieldCheck, UserPlus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollableTable } from "@/components/ui/scrollable-table";
import { CreateShopForm, CreateSuperAdminForm } from "./admin-forms";
import { EditShopForm } from "./shop-edit-form";
import { Flash } from "@/components/ui/flash";
import { Field, Input } from "@/components/ui/form-controls";
import { requireSuperAdmin } from "@/lib/auth";
import { getShop, listShops, listSuperAdmins } from "@/lib/procedures";
import { formatDateTime } from "@/lib/utils";

import { closeShop, createShop, createSuperAdmin, openShop } from "./actions";

export const instant = false;

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ flash?: string; error?: string; edit?: string }>;
}) {
  const session = await requireSuperAdmin();
  const { flash, error, edit } = await searchParams;
  const [shops, superAdmins] = await Promise.all([listShops(), listSuperAdmins()]);
  const editing = edit ? await getShop(edit) : null;

  return (
    <div className=" space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Shops</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Global view of every shop. Open a shop when you need to work inside it; shop users only ever see their own shop.
          </p>
        </div>
        <Link href="/admin/subscriptions" className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-alt)]">
          <CreditCard size={14} /> Subscriptions
        </Link>
      </div>
      {session.shopId ? (
        <form action={closeShop}>
          <Button type="submit" variant="outline">View all shops</Button>
        </form>
      ) : null}

      <Flash message={flash} />
      {error ? <p role="alert" className="rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{decodeURIComponent(error)}</p> : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-6">
          <ScrollableTable
            total={shops.length}
            header={<CardHeader><CardTitle className="flex items-center gap-2"><Building2 size={16} /> All shops</CardTitle></CardHeader>}
            className="overflow-hidden"
            data-guide="admin-shops-table"
            head={<tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]"><th className="px-5 py-3 font-semibold">Shop</th><th className="px-3 py-3 font-semibold">City</th><th className="px-3 py-3 font-semibold">Users</th><th className="px-3 py-3 font-semibold">Created</th><th className="px-5 py-3 text-right font-semibold">Action</th></tr>}
          >
            {shops.map((shop) => (
              <tr key={shop.id}>
                <td className="px-5 py-3"><p className="font-medium text-[var(--text)]">{shop.name}</p><p className="text-xs text-[var(--text-muted)]">{shop.phone ?? "\u2014"}</p></td>
                <td className="px-3 py-3 text-[var(--text)]">{shop.city ?? "\u2014"}</td>
                <td className="px-3 py-3 text-[var(--text)]">{shop.user_count}</td>
                <td className="px-3 py-3 text-[var(--text)]">{formatDateTime(shop.created_at)}</td>
                <td className="px-5 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <Link href={`/admin?edit=${shop.id}`} className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-1.5 text-xs font-semibold text-[var(--color-teal)] hover:bg-[var(--row-hover)]">
                      <Pencil size={13} /> Edit
                    </Link>
                    {shop.id === session.shopId ? (
                      <Badge tone="emerald">Open</Badge>
                    ) : (
                      <form action={openShop.bind(null, shop.id)}><Button type="submit" variant="ghost">Open</Button></form>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </ScrollableTable>

          <ScrollableTable
            total={superAdmins.length}
            header={<CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck size={16} /> Super admins</CardTitle></CardHeader>}
            className="overflow-hidden"
            head={<tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]"><th className="px-5 py-3 font-semibold">User</th><th className="px-3 py-3 font-semibold">Status</th><th className="px-5 py-3 font-semibold">Created</th></tr>}
          >
            {superAdmins.map((admin) => (
              <tr key={admin.id}>
                <td className="px-5 py-3"><p className="font-medium text-[var(--text)]">{admin.display_name || admin.login_name}</p><p className="text-xs text-[var(--text-muted)]">{admin.login_name}</p></td>
                <td className="px-3 py-3"><Badge tone={admin.is_active ? "emerald" : "slate"}>{admin.is_active ? "Active" : "Inactive"}</Badge></td>
                <td className="px-5 py-3 text-[var(--text)]">{formatDateTime(admin.created_at)}</td>
              </tr>
            ))}
          </ScrollableTable>
        </div>

        <div className="space-y-6 self-start sticky top-20 max-h-[calc(100vh-120px)] overflow-y-auto">
          {editing ? (
            <Card className="h-fit">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Pencil size={16} /> Edit {editing.name}</CardTitle>
                <Link href="/admin" className="text-xs font-semibold text-[var(--color-teal)] hover:underline">Cancel edit</Link>
              </CardHeader>
              <CardBody>
                <EditShopForm key={editing.id} shop={{ id: editing.id, name: editing.name ?? "", greeting: editing.greeting ?? "", address: editing.address ?? "", city: editing.city ?? "", state: editing.state ?? "", phone: editing.phone ?? "", email: editing.email ?? "", pin: editing.pin ?? "", website: editing.website ?? "", licenseNumber: editing.license_number ?? "", gstTinNumber: editing.gst_tin_number ?? "", cstNumber: editing.cst_number ?? "" }} />
              </CardBody>
            </Card>
          ) : null}

          <Card className="h-fit" data-guide="admin-shop-form">
            <CardHeader><CardTitle className="flex items-center gap-2"><Building2 size={16} /> New shop</CardTitle></CardHeader>
            <CardBody>
              <CreateShopForm />
            </CardBody>
          </Card>

          <Card className="h-fit" data-guide="admin-super-admin-form">
            <CardHeader><CardTitle className="flex items-center gap-2"><UserPlus size={16} /> Add super admin</CardTitle></CardHeader>
            <CardBody>
              <CreateSuperAdminForm />
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
