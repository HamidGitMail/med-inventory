import Link from"next/link";
import { Trash2, UserPlus } from"lucide-react";

import { Badge } from"@/components/ui/badge";
import { Button } from"@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { ScrollableTable } from"@/components/ui/scrollable-table";
import { LabelsPanel } from"./labels-panel";
import { AddUserForm, ChangeIdForm, ShopProfileForm } from "./settings-forms";
import { GlobalSettingsForm } from "./global-settings-form";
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
 labels:"Labels",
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
 const canReadLabels = session.isSuperAdmin || hasAccess(moduleAccess, MODULE.LABELS, ACCESS.READ);
 const tabs = ["shop","global", ...(canReadLabels ? ["labels"] : []),"change-id","backup","audit","about", ...(canManageUsers ? ["users"] : [])];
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
 <div className="flex flex-wrap rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5" data-guide="settings-tabs">
 {tabs.map((key) => (
 <Link key={key} href={`/settings?tab=${key}`} className={activeTab === key ?"rounded-md bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] shadow-card" :"rounded-md px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"}>
 {tabLabels[key]}
 </Link>
 ))}
 </div>
 </div>

 <Flash message={flash} />
 {error ? <p role="alert" className="rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{decodeURIComponent(error)}</p> : null}


 {activeTab === "global" ? (
 <Card>
 <CardHeader><CardTitle>Global settings</CardTitle><p className="mt-1 text-sm text-[var(--text-muted)]">Defaults used across billing/stock (legacy Global Setting parity). Values are saved per shop.</p></CardHeader>
 <CardBody>
 <GlobalSettingsForm defaults={{
   currency: g("Currency","Rs"),
   billVat: g("BillVAT","0.0000"),
   billDiscount: g("BillDiscount","0.0000"),
   invoiceDiscount: g("InvoiceDiscount","0.0000"),
   invoiceMarkup: g("InvoiceMarkup","0.0000"),
   sellQty: g("SellQty","1"),
   receiveQty: g("ReceiveQty","1"),
   expiryAlertBefore: g("ExpiryAlertBefore","30"),
   lowStockAlert: g("LowStockAlert","0"),
   negativeStock: g("NegativeStock","0"),
   directPrint: g("DirectPrint","0")==="1",
   hideRate: g("HideRate","0")==="1",
   fetchCic: g("FetchCIC","0")==="1",
   allowExpiredSale: g("AllowExpiredSale","0")==="1",
   fetchDic: g("FetchDIC","0")==="1",
   autoBackupFreq: g("AutoBackupFreq","off"),
 }} />
 </CardBody>
 </Card>
 ) : activeTab ==="shop" ? (
 <Card data-guide="settings-shop-profile">
 <CardHeader><CardTitle>Shop profile</CardTitle></CardHeader>
 <CardBody>
 <ShopProfileForm defaults={{
            name: settings?.name ?? "",
            greeting: settings?.greeting ?? "",
            address: settings?.address ?? "",
            city: settings?.city ?? "",
            state: settings?.state ?? "",
            phone: settings?.phone ?? "",
            email: settings?.email ?? "",
            pin: settings?.pin ?? "",
            website: settings?.website ?? "",
            licenseNumber: settings?.license_number ?? "",
            gstTinNumber: settings?.gst_tin_number ?? "",
            cstNumber: settings?.cst_number ?? "",
            stateCode: settings?.state_code ?? "",
          }} />
 <ShopLogoForm hasLogo={hasLogo} />
 </CardBody>
 </Card>
 ) : activeTab ==="labels" ? (
 <LabelsPanel shopId={session.shopId} />
 ) : activeTab ==="change-id" ? (
 <Card className="max-w-2xl" data-guide="settings-change-id">
 <CardHeader><CardTitle>Change ID</CardTitle></CardHeader>
 <CardBody>
 <p className="mb-4 text-sm text-[var(--text-muted)]">
 Renames an account code, bill number, invoice number or item name, and updates the records that refer to it. Use it to correct a typo; the new ID must not already be in use.
 </p>
 <ChangeIdForm />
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
 <ScrollableTable
 total={users.length}
 header={<CardHeader><CardTitle>Users</CardTitle></CardHeader>}
 className="overflow-hidden"
 head={<tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]"><th className="px-5 py-3 font-semibold">User</th><th className="px-3 py-3 font-semibold">Role</th><th className="px-3 py-3 font-semibold">Status</th><th className="px-5 py-3 text-right font-semibold">Action</th></tr>}
 >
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
 </ScrollableTable>

 <Card className="h-fit self-start sticky top-20 max-h-[calc(100vh-120px)] overflow-y-auto">
 <CardHeader><CardTitle className="flex items-center gap-2"><UserPlus size={16} /> Add user</CardTitle></CardHeader>
 <CardBody>
 <AddUserForm roles={roles.map(r=>({id:r.id,name:r.name}))} />
 </CardBody>
 </Card>
 </div>
 )}
 </div>
 );
}

