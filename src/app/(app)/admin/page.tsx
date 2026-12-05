import { Building2, ShieldCheck, UserPlus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { StatefulForm } from "@/components/ui/stateful-form";
import { Flash } from "@/components/ui/flash";
import { Field, Input } from "@/components/ui/form-controls";
import { requireSuperAdmin } from "@/lib/auth";
import { listShops, listSuperAdmins } from "@/lib/procedures";
import { formatDate } from "@/lib/utils";

import { createShop, createSuperAdmin, openShop } from "./actions";

export const instant = false;

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ flash?: string; error?: string }>;
}) {
  const session = await requireSuperAdmin();
  const { flash, error } = await searchParams;
  const [shops, superAdmins] = await Promise.all([listShops(), listSuperAdmins()]);

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Shops</h1>
        <p className="mt-1 text-sm text-slate-500">
          Super admin area. Open any shop to view or configure it; shop users only ever see their own shop.
        </p>
      </div>

      <Flash message={flash} />
      {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{decodeURIComponent(error)}</p> : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <CardHeader><CardTitle className="flex items-center gap-2"><Building2 size={16} /> All shops</CardTitle></CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3 font-semibold">Shop</th><th className="px-3 py-3 font-semibold">City</th><th className="px-3 py-3 font-semibold">Users</th><th className="px-3 py-3 font-semibold">Created</th><th className="px-5 py-3 text-right font-semibold">Action</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {shops.map((shop) => (
                    <tr key={shop.id}>
                      <td className="px-5 py-3"><p className="font-medium text-slate-900">{shop.name}</p><p className="text-xs text-slate-500">{shop.phone ?? "â€”"}</p></td>
                      <td className="px-3 py-3 text-slate-600">{shop.city ?? "â€”"}</td>
                      <td className="px-3 py-3 text-slate-600">{shop.user_count}</td>
                      <td className="px-3 py-3 text-slate-600">{formatDate(shop.created_at)}</td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end">
                          {shop.id === session.shopId ? (
                            <Badge tone="emerald">Open</Badge>
                          ) : (
                            <form action={openShop.bind(null, shop.id)}><Button type="submit" variant="ghost">Open</Button></form>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck size={16} /> Super admins</CardTitle></CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3 font-semibold">User</th><th className="px-3 py-3 font-semibold">Status</th><th className="px-5 py-3 font-semibold">Created</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {superAdmins.map((admin) => (
                    <tr key={admin.id}>
                      <td className="px-5 py-3"><p className="font-medium text-slate-900">{admin.display_name || admin.login_name}</p><p className="text-xs text-slate-500">{admin.login_name}</p></td>
                      <td className="px-3 py-3"><Badge tone={admin.is_active ? "emerald" : "slate"}>{admin.is_active ? "Active" : "Inactive"}</Badge></td>
                      <td className="px-5 py-3 text-slate-600">{formatDate(admin.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="h-fit">
            <CardHeader><CardTitle className="flex items-center gap-2"><Building2 size={16} /> New shop</CardTitle></CardHeader>
            <CardBody>
              <StatefulForm action={createShop} className="space-y-4">
                <Field label="Shop name" htmlFor="name"><Input id="name" name="name" required /></Field>
                <Field label="City" htmlFor="city"><Input id="city" name="city" /></Field>
                <Field label="Phone" htmlFor="phone"><Input id="phone" name="phone" /></Field>
                <p className="pt-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Owner login</p>
                <Field label="Login name" htmlFor="ownerLoginName"><Input id="ownerLoginName" name="ownerLoginName" required /></Field>
                <Field label="Display name" htmlFor="ownerDisplayName"><Input id="ownerDisplayName" name="ownerDisplayName" /></Field>
                <Field label="Password" htmlFor="ownerPassword"><Input id="ownerPassword" name="ownerPassword" type="password" required /></Field>
                <Button type="submit">Create shop</Button>
              </StatefulForm>
            </CardBody>
          </Card>

          <Card className="h-fit">
            <CardHeader><CardTitle className="flex items-center gap-2"><UserPlus size={16} /> Add super admin</CardTitle></CardHeader>
            <CardBody>
              <StatefulForm action={createSuperAdmin} className="space-y-4">
                <Field label="Login name" htmlFor="loginName"><Input id="loginName" name="loginName" required /></Field>
                <Field label="Display name" htmlFor="displayName"><Input id="displayName" name="displayName" /></Field>
                <Field label="Password" htmlFor="password"><Input id="password" name="password" type="password" required /></Field>
                <Button type="submit">Add super admin</Button>
              </StatefulForm>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
