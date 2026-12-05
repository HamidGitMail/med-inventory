import Link from "next/link";
import { Trash2, UserPlus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { StatefulForm } from "@/components/ui/stateful-form";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Flash } from "@/components/ui/flash";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { requireSession } from "@/lib/auth";
import { getSettings, listUsers } from "@/lib/procedures";

import { changeIdRecord, deleteUser, saveSettings, saveUser } from "./actions";

export const instant = false;

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; flash?: string; error?: string }>;
}) {
  const session = await requireSession();
  const { tab = "shop", flash, error } = await searchParams;
  const activeTab = tab === "users" ? "users" : tab === "change-id" ? "change-id" : "shop";
  const [settings, users] = await Promise.all([
    getSettings(session.shopId),
    listUsers(session.shopId),
  ]);

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Settings</h1>
          <p className="mt-1 text-sm text-slate-500">Shop profile and user access.</p>
        </div>
        <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          {["shop", "users", "change-id"].map((item) => (
            <Link key={item} href={`/settings?tab=${item}`} className={activeTab === item ? "rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-sm" : "rounded-md px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"}>
              {item === "shop" ? "Shop profile" : item === "users" ? "Users" : "Change ID"}
            </Link>
          ))}
        </div>
      </div>

      <Flash message={flash} />
      {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{decodeURIComponent(error)}</p> : null}

      {activeTab === "shop" ? (
        <Card>
          <CardHeader><CardTitle>Shop profile</CardTitle></CardHeader>
          <CardBody>
            <StatefulForm action={saveSettings} className="grid gap-4 sm:grid-cols-2">
              <Field label="Shop name" htmlFor="name"><Input id="name" name="name" defaultValue={settings?.name ?? ""} required /></Field>
              <Field label="Greeting" htmlFor="greeting"><Input id="greeting" name="greeting" defaultValue={settings?.greeting ?? ""} /></Field>
              <div className="sm:col-span-2"><Field label="Address" htmlFor="address"><Textarea id="address" name="address" defaultValue={settings?.address ?? ""} /></Field></div>
              <Field label="City" htmlFor="city"><Input id="city" name="city" defaultValue={settings?.city ?? ""} /></Field>
              <Field label="State" htmlFor="state"><Input id="state" name="state" defaultValue={settings?.state ?? ""} /></Field>
              <Field label="Phone" htmlFor="phone"><Input id="phone" name="phone" defaultValue={settings?.phone ?? ""} /></Field>
              <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" defaultValue={settings?.email ?? ""} /></Field>
              <Field label="PIN" htmlFor="pin"><Input id="pin" name="pin" defaultValue={settings?.pin ?? ""} /></Field>
              <Field label="Website" htmlFor="website"><Input id="website" name="website" defaultValue={settings?.website ?? ""} /></Field>
              <Field label="License number" htmlFor="licenseNumber"><Input id="licenseNumber" name="licenseNumber" defaultValue={settings?.license_number ?? ""} /></Field>
              <Field label="GST/TIN number" htmlFor="gstTinNumber"><Input id="gstTinNumber" name="gstTinNumber" defaultValue={settings?.gst_tin_number ?? ""} /></Field>
              <Field label="CST number" htmlFor="cstNumber"><Input id="cstNumber" name="cstNumber" defaultValue={settings?.cst_number ?? ""} /></Field>
              <div className="sm:col-span-2"><Button type="submit">Save settings</Button></div>
            </StatefulForm>
          </CardBody>
        </Card>
      ) : activeTab === "change-id" ? (
        <Card className="max-w-2xl">
          <CardHeader><CardTitle>Change ID</CardTitle></CardHeader>
          <CardBody>
            <p className="mb-4 text-sm text-slate-500">
              Renames an account code, bill number, invoice number or item name, and updates the records that refer to it. Use it to correct a typo; the new ID must not already be in use.
            </p>
            <StatefulForm action={changeIdRecord} className="grid gap-4 sm:grid-cols-2">
              <Field label="What to change" htmlFor="kind">
                <Select id="kind" name="kind" defaultValue="account">
                  <option value="account">Account code</option>
                  <option value="bill">Bill number</option>
                  <option value="invoice">Invoice number</option>
                  <option value="item">Item name</option>
                </Select>
              </Field>
              <div />
              <Field label="Current ID" htmlFor="oldValue">
                <Input id="oldValue" name="oldValue" required />
              </Field>
              <Field label="New ID" htmlFor="newValue">
                <Input id="newValue" name="newValue" required />
              </Field>
              <div className="sm:col-span-2"><Button type="submit">Change ID</Button></div>
            </StatefulForm>
          </CardBody>
        </Card>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
          <Card className="overflow-hidden">
            <CardHeader><CardTitle>Users</CardTitle></CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3 font-semibold">User</th><th className="px-3 py-3 font-semibold">Role</th><th className="px-3 py-3 font-semibold">Status</th><th className="px-5 py-3 text-right font-semibold">Action</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((user) => (
                    <tr key={user.id}>
                      <td className="px-5 py-3"><p className="font-medium text-slate-900">{user.display_name || user.login_name}</p><p className="text-xs text-slate-500">{user.login_name}</p></td>
                      <td className="px-3 py-3"><Badge tone="slate">{user.role}</Badge></td>
                      <td className="px-3 py-3"><Badge tone={user.is_active ? "emerald" : "slate"}>{user.is_active ? "Active" : "Inactive"}</Badge></td>
                      <td className="px-5 py-3"><div className="flex justify-end"><form action={deleteUser.bind(null, user.id)}><ConfirmSubmit message="Delete this user?" className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></ConfirmSubmit></form></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="h-fit">
            <CardHeader><CardTitle className="flex items-center gap-2"><UserPlus size={16} /> Add user</CardTitle></CardHeader>
            <CardBody>
              <StatefulForm action={saveUser} className="space-y-4">
                <Field label="Login name" htmlFor="loginName"><Input id="loginName" name="loginName" required /></Field>
                <Field label="Display name" htmlFor="displayName"><Input id="displayName" name="displayName" /></Field>
                <Field label="Role" htmlFor="role"><Select id="role" name="role" defaultValue="STAFF"><option value="OWNER">Owner</option><option value="ADMIN">Admin</option><option value="STAFF">Staff</option></Select></Field>
                <Field label="Password" htmlFor="password"><Input id="password" name="password" type="password" required /></Field>
                <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" name="isActive" defaultChecked className="rounded border-slate-300" /> Active</label>
                <Button type="submit">Add user</Button>
              </StatefulForm>
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}

