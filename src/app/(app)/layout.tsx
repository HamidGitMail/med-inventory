import { AppNav } from "@/components/app-nav";
import { requireSession } from "@/lib/auth";
import { getShop } from "@/lib/procedures";

// Auth and shop data are read per request, so this segment may block.
export const instant = false;

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();

  const shop = await getShop(session.shopId);

  return (
    <div className="min-h-screen bg-slate-50">
      <AppNav
        shopName={shop?.name ?? "Your shop"}
        userName={session.loginName}
        role={session.role}
      />
      <main className="md:pl-64">{children}</main>
    </div>
  );
}
