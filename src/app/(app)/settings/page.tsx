import Link from "next/link";
import { Trash2, UserPlus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { StatefulForm } from "@/components/ui/stateful-form";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Flash } from "@/components/ui/flash";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { requireCapability } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getSettings, getShopLogo, listAuditLog, listGlobalSettings, listUsers } from "@/lib/procedures";

import { changeIdRecord, deleteUser, saveGlobalSettings, saveSettings, saveUser } from "./actions";
import { AboutPanel, AuditPanel, BackupPanel, ImportPanel, ShopLogoForm } from "./panels";

const tabLabels: Record<string, string> = {
  shop: "Shop profile",
  global: "Global settings",
  users: "Users",
  "change-id": "Change ID",
  backup: "Backup & restore",
  import: "Import",
  audit: "Audit log",
  about: "About",
};

export const instant = false;

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; flash?: string; error?: string }>;
}) {
  const session = await requireCapability("manage");
  const { tab = "shop", flash, error } = await searchParams;
  const isOwner = can(session.role, "owner");
  const tabs = ["shop", "global", "change-id", "backup", "import", "audit", "about", ...(isOwner ? ["users"] : [])];
  const activeTab = tabs.includes(tab) ? tab : "shop";
  const [settings, users, globalRows, logo, auditRows] = await Promise.all([
    getSettings(session.shopId),
    activeTab === "users" ? listUsers(session.shopId) : Promise.resolve([]),
    listGlobalSettings(session.shopId),
    activeTab === "shop" ? getShopLogo(session.shopId) : Promise.resolve(null),
    activeTab === "audit" ? listAuditLog(session.shopId) : Promise.resolve([]),
  ]);
  const hasLogo = Boolean(logo);
  const gs = new Map(globalRows.map((r) => [r.param_name, r.param_value ?? ""]));
  const g = (name: string, fallback = "") => gs.get(name) ?? fallback;

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Settings</h1>
          <p className="mt-1 text-sm text-slate-500">Shop profile and user access.</p>
        </div>
        <div className="flex flex-wrap rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          {tabs.map((key) => (
            <Link key={key} href={`/settings?tab=${key}`} className={activeTab === key ? "rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-sm" : "rounded-md px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"}>
              {tabLabels[key]}
            </Link>
          ))}
        </div>
      </div>

      <Flash message={flash} />
      {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{decodeURIComponent(error)}</p> : null}


      {activeTab === "global" ? (
        <Card>
          <CardHeader><CardTitle>Global settings</CardTitle><p className="mt-1 text-sm text-slate-500">Defaults used across billing/stock (legacy Global Setting parity). Values are saved per shop.</p></CardHeader>
          <CardBody>
            <StatefulForm action={saveGlobalSettings} className="space-y-6">
              <input type="hidden" name="tabName" value="General" />
              <div>
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Regional</p>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Currency symbol" htmlFor="gs__Currency"><Input id="gs__Currency" name="gs__Currency" defaultValue={g("Currency","Rs")} placeholder="Rs" /></Field>
                </div>
              </div>
              <div>
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Billing defaults</p>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Default bill GST %" htmlFor="gs__BillVAT"><Input id="gs__BillVAT" name="gs__BillVAT" type="number" step="0.0001" defaultValue={g("BillVAT","0.0000")} /></Field>
                  <Field label="Default bill discount %" htmlFor="gs__BillDiscount"><Input id="gs__BillDiscount" name="gs__BillDiscount" type="number" step="0.0001" defaultValue={g("BillDiscount","0.0000")} /></Field>
                  <Field label="Default invoice discount %" htmlFor="gs__InvoiceDiscount"><Input id="gs__InvoiceDiscount" name="gs__InvoiceDiscount" type="number" step="0.0001" defaultValue={g("InvoiceDiscount","0.0000")} /></Field>
                  <Field label="Default invoice markup %" htmlFor="gs__InvoiceMarkup"><Input id="gs__InvoiceMarkup" name="gs__InvoiceMarkup" type="number" step="0.0001" defaultValue={g("InvoiceMarkup","0.0000")} /></Field>
                  <Field label="Default sell qty" htmlFor="gs__SellQty"><Input id="gs__SellQty" name="gs__SellQty" type="number" step="0.01" defaultValue={g("SellQty","1")} /></Field>
                  <Field label="Default receive qty" htmlFor="gs__ReceiveQty"><Input id="gs__ReceiveQty" name="gs__ReceiveQty" type="number" step="0.01" defaultValue={g("ReceiveQty","1")} /></Field>
                </div>
              </div>
              <div>
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Alerts & behavior</p>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Expiry alert before (days)" htmlFor="gs__ExpiryAlertBefore"><Input id="gs__ExpiryAlertBefore" name="gs__ExpiryAlertBefore" type="number" step="1" min="0" defaultValue={g("ExpiryAlertBefore","30")} /></Field>
                  <Field label="Low stock threshold" htmlFor="gs__LowStockAlert"><Input id="gs__LowStockAlert" name="gs__LowStockAlert" type="number" step="1" min="0" defaultValue={g("LowStockAlert","0")} /></Field>
                  <Field label="Negative stock allowed (1=yes,0=no)" htmlFor="gs__NegativeStock"><Input id="gs__NegativeStock" name="gs__NegativeStock" type="number" min="0" max="1" defaultValue={g("NegativeStock","0")} /></Field>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="flex items-center gap-2 text-sm text-slate-700"><input type="hidden" name="gs__DirectPrint" value="0" /><input type="checkbox" name="gs__DirectPrint" value="1" defaultChecked={g("DirectPrint","0")==="1"} className="rounded border-slate-300" /> Direct print invoice/bill</label>
                  <label className="flex items-center gap-2 text-sm text-slate-700"><input type="hidden" name="gs__HideRate" value="0" /><input type="checkbox" name="gs__HideRate" value="1" defaultChecked={g("HideRate","0")==="1"} className="rounded border-slate-300" /> Hide rate on print</label>
                  <label className="flex items-center gap-2 text-sm text-slate-700"><input type="hidden" name="gs__FetchCIC" value="0" /><input type="checkbox" name="gs__FetchCIC" value="1" defaultChecked={g("FetchCIC","0")==="1"} className="rounded border-slate-300" /> Fetch customer item control defaults</label>
                  <label className="flex items-center gap-2 text-sm text-slate-700"><input type="hidden" name="gs__AllowExpiredSale" value="0" /><input type="checkbox" name="gs__AllowExpiredSale" value="1" defaultChecked={g("AllowExpiredSale","0")==="1"} className="rounded border-slate-300" /> Allow selling expired batches</label>
                  <label className="flex items-center gap-2 text-sm text-slate-700"><input type="hidden" name="gs__FetchDIC" value="0" /><input type="checkbox" name="gs__FetchDIC" value="1" defaultChecked={g("FetchDIC","0")==="1"} className="rounded border-slate-300" /> Fetch distributor item control defaults</label>
                </div>
              </div>
              <div>
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Offers / pricing notes</p>
                <p className="text-sm text-slate-600">Line-level free qty, discount and GST are supported on bills/invoices. Use the defaults above for standard pricing; item-specific pricing can be managed from item/account controls.</p>
              </div>
              <Button type="submit">Save global settings</Button>
            </StatefulForm>
          </CardBody>
        </Card>
      ) : activeTab === "shop" ? (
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
            <ShopLogoForm hasLogo={hasLogo} />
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
      ) : activeTab === "backup" ? (
        <BackupPanel canRestore={isOwner} />
      ) : activeTab === "import" ? (
        <ImportPanel />
      ) : activeTab === "audit" ? (
        <AuditPanel rows={auditRows} />
      ) : activeTab === "about" ? (
        <AboutPanel role={session.role} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
          <Card className="overflow-hidden">
            <CardHeader><CardTitle>Users</CardTitle></CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500"><th className="px-5 py-3 font-semibold">User</th><th className="px-3 py-3 font-semibold">Role</th><th className="px-3 py-3 font-semibold">Status</th><th className="px-5 py-3 text-right font-semibold">Action</th></tr></thead>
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

