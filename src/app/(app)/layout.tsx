import Link from"next/link";
import { cookies } from"next/headers";
import { redirect } from"next/navigation";
import type { Alert } from"@/components/ui/notification-bell";
import { AppShell } from"@/components/app-nav";
import { VoiceAssistant } from"@/components/voice-assistant";
import { CurrencyProvider } from"@/components/currency-context";
import { LabelsProvider } from"@/components/labels-context";
import { requireSession, getModuleAccess } from"@/lib/auth";
import { getLabelMap, getShop, getUserStatus, listGlobalSettings, listStockAlerts, listUserShops } from"@/lib/procedures";
import { prisma } from"@/lib/db";
import { formatDate, setCurrency, setTimezone } from"@/lib/utils";

// Auth and shop data are read per request, so this segment may block.
export const instant = false;

export default async function AppLayout({
 children,
}: {
 children: React.ReactNode;
}) {
 const session = await requireSession();
 setTimezone((await cookies()).get("tz")?.value);

 if (!session.isSuperAdmin && session.userId) {
 const activeSub = await prisma.subscription.findFirst({
 where: { userId: session.userId, status: "ACTIVE", expiresAt: { gte: new Date() } },
 });
 if (!activeSub) {
 redirect("/subscribe?plan=yearly&expired=1");
 }
 }

 const [shop, globalRows, status, accessMap, userShops, labelMap] = await Promise.all([
 getShop(session.shopId),
 listGlobalSettings(session.shopId),
 session.isSuperAdmin ? Promise.resolve(null) : getUserStatus(session.shopId, session.userId),
 session.isSuperAdmin ? Promise.resolve(new Map<string, number>()) : getModuleAccess(session.roleId),
 session.isSuperAdmin ? Promise.resolve([]) : listUserShops(session.userId),
 session.shopId ? getLabelMap(session.shopId) : Promise.resolve({}),
 ]);

 const roleName = session.isSuperAdmin ?"Super Admin" : (status?.role_name ??"—");
 const moduleAccess = Object.fromEntries(accessMap);

 const gs = new Map(globalRows.map((r) => [r.param_name, r.param_value ??""]));
 const expiryDays = Number(gs.get("ExpiryAlertBefore") ?? 30);
 const lowThreshold = Number(gs.get("LowStockAlert") ?? 0);
 const rawAlerts = await listStockAlerts(
 session.shopId,
 Number.isFinite(expiryDays) ? expiryDays : 30,
 Number.isFinite(lowThreshold) ? lowThreshold : 0
 );

 const alerts: Alert[] = rawAlerts.slice(0, 30).map((a) => ({
 kind: a.kind as Alert["kind"],
 item_name: a.item_name,
 batch: a.batch,
 detail:
 a.kind ==="EXPIRED"
 ? `Expired ${formatDate(a.exp_date)}`
 : a.kind ==="NEAR_EXPIRY"
 ? `Expires ${formatDate(a.exp_date)} (${a.days_left}d left)`
 : `In stock ${Number(a.qty)} · reorder at ${Number(a.threshold)}`,
 }));

 const currencySymbol = gs.get("Currency") ||"Rs";
 setCurrency(currencySymbol);

 return (
 <CurrencyProvider symbol={currencySymbol}>
 <LabelsProvider labels={labelMap}>
 <div className="min-h-screen bg-[var(--background)]">
 <AppShell
 shopName={session.isSuperAdmin && !session.shopId ?"All shops" : (shop?.name ??"Your shop")}
 userName={session.loginName}
 roleName={roleName}
 moduleAccess={moduleAccess}
 isSuperAdmin={session.isSuperAdmin}
 multiShop={session.isSuperAdmin || userShops.length > 1}
 alerts={alerts}
 >
 {session.isSuperAdmin && !session.shopId ? (
 <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
 You are browsing as Super Admin without a shop selected. <Link href="/admin" className="font-semibold underline">Open a shop</Link> to see its invoices, bills, accounts and items.
 </div>
 ) : null}
 {children}
 </AppShell>
 <VoiceAssistant />
 </div>
 </LabelsProvider>
 </CurrencyProvider>
 );
}
