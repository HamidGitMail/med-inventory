import Link from"next/link";
import { Trash2, UserPlus } from"lucide-react";

import { Badge } from"@/components/ui/badge";
import { Button } from"@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { StatefulForm } from"@/components/ui/stateful-form";
import { ConfirmSubmit } from"@/components/ui/confirm-submit";
import { Flash } from"@/components/ui/flash";
import { Field, Input, Select, Textarea } from"@/components/ui/form-controls";
import { requireAccess } from"@/lib/auth";
import { ACCESS, MODULE, hasAccess } from"@/lib/modules";
import { getModuleAccess } from"@/lib/modules";
import { getSettings, getShopLogo, listAuditLog, listGlobalSettings, listRoles, listUsers } from"@/lib/procedures";

import { changeIdRecord, deleteUser, saveGlobalSettings, saveSettings, saveUser, toggleUserActive } from"./actions";
import { AboutPanel, AuditPanel, BackupPanel, ShopLogoForm } from"./panels";

const tabLabels: Record<string, string> = {
 shop:"Shop profile",
 global:"Global settings",
 users:"Users",
"change-id":"Change ID",
 backup:"Backup & restore",
 audit:"Audit log",
 about:"About",
};

export const instant = false;

export default async function SettingsPage({
 searchParams,
}: {
 searchParams: Promise<{ tab?: string; flash?: string; error?: string }>;
}) {
 const session = await requireAccess(MODULE.SETTINGS, ACCESS.READ);
 const { tab ="shop", flash, error } = await searchParams;
 const moduleAccess = session.isSuperAdmin ? new Map<string, number>() : await getModuleAccess(session.roleId);
 const canManageUsers = session.isSuperAdmin || hasAccess(moduleAccess, MODULE.USERS, ACCESS.WRITE);
 const tabs = ["shop","global","change-id","backup","audit","about", ...(canManageUsers ? ["users"] : [])];
 const activeTab = tabs.includes(tab) ? tab :"shop";
 const [settings, users, globalRows, logo, auditRows, roles] = await Promise.all([
 getSettings(session.shopId),
 activeTab ==="users" ? listUsers(session.shopId) : Promise.resolve([]),
 listGlobalSettings(session.shopId),
 activeTab ==="shop" ? getShopLogo(session.shopId) : Promise.resolve(null),
 activeTab ==="audit" ? listAuditLog(session.shopId) : Promise.resolve([]),
 listRoles(session.shopId),
 ]);
 const hasLogo = Boolean(logo);
 const gs = new Map(globalRows.map((r) => [r.param_name, r.param_value ??""]));
 const g = (name: string, fallback ="") => gs.get(name) ?? fallback;

 return (
 <div className=" space-y-6">
 <div className="flex flex-wrap items-end justify-between gap-3">
 <div>
 <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Settings</h1>
 <p className="mt-1 text-sm text-[var(--text-muted)]">Shop profile and user access.</p>
 </div>
 <div className="flex flex-wrap rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
 {tabs.map((key) => (
 <Link key={key} href={`/settings?tab=${key}`} className={activeTab === key ?"rounded-md bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] shadow-card" :"rounded-md px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"}>
 {tabLabels[key]}
 </Link>
 ))}
 </div>
 </div>

 <Flash message={flash} />
 {error ? <p role="alert" className="rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{decodeURIComponent(error)}</p> : null}


 {activeTab ==="global" ? (
 <Card>
 <CardHeader><CardTitle>Global settings</CardTitle><p className="mt-1 text-sm text-[var(--text-muted)]">Defaults used across billing/stock (legacy Global Setting parity). Values are saved per shop.</p></CardHeader>
 <CardBody>
 <StatefulForm action={saveGlobalSettings} className="space-y-6">
 <input type="hidden" name="tabName" value="General" />
 <div>
 <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Regional</p>
 <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
 <Field label="Currency symbol" htmlFor="gs__Currency"><Input id="gs__Currency" name="gs__Currency" defaultValue={g("Currency","Rs")} placeholder="Rs" /></Field>
 </div>
 </div>
 <div>
 <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Billing defaults</p>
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
 <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Alerts & behavior</p>
 <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
 <Field label="Expiry alert before (days)" htmlFor="gs__ExpiryAlertBefore"><Input id="gs__ExpiryAlertBefore" name="gs__ExpiryAlertBefore" type="number" step="1" min="0" defaultValue={g("ExpiryAlertBefore","30")} /></Field>
 <Field label="Low stock threshold" htmlFor="gs__LowStockAlert"><Input id="gs__LowStockAlert" name="gs__LowStockAlert" type="number" step="1" min="0" defaultValue={g("LowStockAlert","0")} /></Field>
 <Field label="Negative stock allowed (1=yes,0=no)" htmlFor="gs__NegativeStock"><Input id="gs__NegativeStock" name="gs__NegativeStock" type="number" min="0" max="1" defaultValue={g("NegativeStock","0")} /></Field>
 </div>
 <div className="mt-4 grid gap-3 sm:grid-cols-2">
 <label className="flex items-center gap-2 text-sm text-[var(--text)]"><input type="hidden" name="gs__DirectPrint" value="0" /><input type="checkbox" name="gs__DirectPrint" value="1" defaultChecked={g("DirectPrint","0")==="1"} className="rounded border-[var(--border)]" /> Direct print invoice/bill</label>
 <label className="flex items-center gap-2 text-sm text-[var(--text)]"><input type="hidden" name="gs__HideRate" value="0" /><input type="checkbox" name="gs__HideRate" value="1" defaultChecked={g("HideRate","0")==="1"} className="rounded border-[var(--border)]" /> Hide rate on print</label>
 <label className="flex items-center gap-2 text-sm text-[var(--text)]"><input type="hidden" name="gs__FetchCIC" value="0" /><input type="checkbox" name="gs__FetchCIC" value="1" defaultChecked={g("FetchCIC","0")==="1"} className="rounded border-[var(--border)]" /> Fetch customer item control defaults</label>
 <label className="flex items-center gap-2 text-sm text-[var(--text)]"><input type="hidden" name="gs__AllowExpiredSale" value="0" /><input type="checkbox" name="gs__AllowExpiredSale" value="1" defaultChecked={g("AllowExpiredSale","0")==="1"} className="rounded border-[var(--border)]" /> Allow selling expired batches</label>
 <label className="flex items-center gap-2 text-sm text-[var(--text)]"><input type="hidden" name="gs__FetchDIC" value="0" /><input type="checkbox" name="gs__FetchDIC" value="1" defaultChecked={g("FetchDIC","0")==="1"} className="rounded border-[var(--border)]" /> Fetch distributor item control defaults</label>
 </div>
 </div>
 <div>
 <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Offers / pricing notes</p>
 <p className="text-sm text-[var(--text)]">Line-level free qty, discount and GST are supported on bills/invoices. Use the defaults above for standard pricing; item-specific pricing can be managed from item/account controls.</p>
 </div>
 <Button type="submit">Save global settings</Button>
 </StatefulForm>
 </CardBody>
 </Card>
 ) : activeTab ==="shop" ? (
 <Card>
 <CardHeader><CardTitle>Shop profile</CardTitle></CardHeader>
 <CardBody>
 <StatefulForm action={saveSettings} className="grid gap-4 sm:grid-cols-2">
 <Field label="Shop name" htmlFor="name"><Input id="name" name="name" defaultValue={settings?.name ??""} required /></Field>
 <Field label="Greeting" htmlFor="greeting"><Input id="greeting" name="greeting" defaultValue={settings?.greeting ??""} /></Field>
 <div className="sm:col-span-2"><Field label="Address" htmlFor="address"><Textarea id="address" name="address" defaultValue={settings?.address ??""} /></Field></div>
 <Field label="City" htmlFor="city"><Input id="city" name="city" defaultValue={settings?.city ??""} /></Field>
 <Field label="State" htmlFor="state"><Input id="state" name="state" defaultValue={settings?.state ??""} /></Field>
 <Field label="Phone" htmlFor="phone"><Input id="phone" name="phone" defaultValue={settings?.phone ??""} /></Field>
 <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" defaultValue={settings?.email ??""} /></Field>
 <Field label="PIN" htmlFor="pin"><Input id="pin" name="pin" defaultValue={settings?.pin ??""} /></Field>
 <Field label="Website" htmlFor="website"><Input id="website" name="website" defaultValue={settings?.website ??""} /></Field>
 <Field label="License number" htmlFor="licenseNumber"><Input id="licenseNumber" name="licenseNumber" defaultValue={settings?.license_number ??""} /></Field>
 <Field label="GST/TIN number" htmlFor="gstTinNumber"><Input id="gstTinNumber" name="gstTinNumber" defaultValue={settings?.gst_tin_number ??""} /></Field>
 <Field label="CST number" htmlFor="cstNumber"><Input id="cstNumber" name="cstNumber" defaultValue={settings?.cst_number ??""} /></Field>
 <div className="sm:col-span-2"><Button type="submit">Save settings</Button></div>
 </StatefulForm>
 <ShopLogoForm hasLogo={hasLogo} />
 </CardBody>
 </Card>
 ) : activeTab ==="change-id" ? (
 <Card className="max-w-2xl">
 <CardHeader><CardTitle>Change ID</CardTitle></CardHeader>
 <CardBody>
 <p className="mb-4 text-sm text-[var(--text-muted)]">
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
 ) : activeTab ==="backup" ? (
 <BackupPanel canRestore={session.isSuperAdmin || hasAccess(moduleAccess, MODULE.SETTINGS, ACCESS.DELETE)} />
 ) : activeTab ==="audit" ? (
 <AuditPanel rows={auditRows} />
 ) : activeTab ==="about" ? (
 <AboutPanel roleName={session.isSuperAdmin ? "Super Admin" : (roles.find((r) => r.id === session.roleId)?.name ?? "—")} />
 ) : (
 <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
 <Card className="overflow-hidden">
 <CardHeader><CardTitle>Users</CardTitle></CardHeader>
 <div className="overflow-x-auto">
 <table className="w-full text-sm">
 <thead><tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]"><th className="px-5 py-3 font-semibold">User</th><th className="px-3 py-3 font-semibold">Role</th><th className="px-3 py-3 font-semibold">Status</th><th className="px-5 py-3 text-right font-semibold">Action</th></tr></thead>
 <tbody className="divide-y divide-[var(--border)]">
 {users.map((user) => (
 <tr key={user.id}>
 <td className="px-5 py-3"><p className="font-medium text-[var(--text)]">{user.display_name || user.login_name}</p><p className="text-xs text-[var(--text-muted)]">{user.login_name}</p></td>
 <td className="px-3 py-3"><Badge tone="slate">{user.role_name}</Badge></td>
 <td className="px-3 py-3">
 <form action={toggleUserActive.bind(null, user.id, !user.is_active)}>
 <button type="submit" title={user.is_active ?"Deactivate" :"Activate"}><Badge tone={user.is_active ?"emerald" :"slate"} className="cursor-pointer">{user.is_active ?"Active" :"Inactive"}</Badge></button>
 </form>
 </td>
 <td className="px-5 py-3"><div className="flex justify-end"><form action={deleteUser.bind(null, user.id)}><ConfirmSubmit message="Delete this user?" className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></ConfirmSubmit></form></div></td>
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
 <Field label="Role" htmlFor="roleId"><Select id="roleId" name="roleId">{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Field>
 <Field label="Password" htmlFor="password"><Input id="password" name="password" type="password" required /></Field>
 <Button type="submit">Add user</Button>
 </StatefulForm>
 </CardBody>
 </Card>
 </div>
 )}
 </div>
 );
}

