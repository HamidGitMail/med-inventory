import { AppShell } from "@/components/app-nav";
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
    <div className="min-h-screen">
      <AppShell
        shopName={shop?.name ?? "Your shop"}
        userName={session.loginName}
        role={session.role}
      >
        {children}
      </AppShell>
    </div>
  );
}
