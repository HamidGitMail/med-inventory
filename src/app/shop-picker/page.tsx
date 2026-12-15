import { cookies } from"next/headers";
import { redirect } from"next/navigation";

import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { listUserShops } from"@/lib/procedures";
import { verifySessionToken } from"@/lib/session-token";

import { selectShop } from"./actions";

export const instant = false;

export default async function ShopPickerPage() {
 const store = await cookies();
 const preToken = store.get("hb_pre_session")?.value;
 if (!preToken) redirect("/login");

 const payload = await verifySessionToken(preToken);
 if (!payload) redirect("/login");

 const shops = await listUserShops(payload.userId);
 if (shops.length === 0) redirect("/login");

 return (
 <div className="flex min-h-screen items-center justify-center bg-[var(--background)] p-4">
 <Card className="w-full max-w-md">
 <CardHeader>
 <CardTitle>Choose a shop</CardTitle>
 <p className="mt-1 text-sm text-[var(--text-muted)]">
 You have access to multiple shops. Select one to continue.
 </p>
 </CardHeader>
 <CardBody className="space-y-2">
 {shops.map((shop) => (
 <form key={shop.shop_id} action={selectShop.bind(null, shop.shop_id)}>
 <button
 type="submit"
 className="flex w-full items-center justify-between rounded-lg border border-[var(--border)] px-4 py-3 text-left transition-colors hover:bg-[var(--row-hover)]"
 >
 <div>
 <p className="font-medium text-[var(--text)]">{shop.shop_name}</p>
 {shop.city ? <p className="text-xs text-[var(--text-muted)]">{shop.city}</p> : null}
 </div>
 <span className="rounded-full bg-[var(--surface-alt)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-muted)]">
 {shop.role_name}
 </span>
 </button>
 </form>
 ))}
 </CardBody>
 </Card>
 </div>
 );
}
