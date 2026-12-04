"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Boxes,
  Building2,
  FileText,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Package,
  PieChart,
  Receipt,
  Settings,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { logout } from "@/app/(app)/actions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  soon?: boolean;
};

const sections: { title: string; items: NavItem[] }[] = [
  {
    title: "Core",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/items", label: "Items", icon: Package },
      { href: "/groups", label: "Groups", icon: FolderTree },
      { href: "/accounts", label: "Accounts", icon: Users },
    ],
  },
  {
    title: "Sales",
    items: [
      { href: "/invoices", label: "Invoices", icon: FileText },
    ],
  },
  {
    title: "Purchases",
    items: [{ href: "/bills", label: "Bills", icon: Receipt }, { href: "/stock", label: "Stock", icon: Boxes }],
  },
  {
    title: "Finance",
    items: [{ href: "/payments", label: "Payments", icon: Wallet }, { href: "/expenses", label: "Expenses", icon: Receipt }],
  },
  {
    title: "Insights",
    items: [
      { href: "/reports", label: "Reports", icon: PieChart },
    ],
  },
  {
    title: "Setup",
    items: [{ href: "/settings", label: "Settings", icon: Settings }],
  },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({
  item,
  pathname,
  compact = false,
}: {
  item: NavItem;
  pathname: string;
  compact?: boolean;
}) {
  const Icon = item.icon;

  if (item.soon) {
    return (
      <span
        className={cn(
          "flex cursor-not-allowed items-center gap-2 rounded-lg text-sm text-slate-400",
          compact ? "shrink-0 px-3 py-2" : "px-3 py-2"
        )}
        title="Coming next"
      >
        <Icon size={16} />
        {item.label}
        {!compact && <Badge className="ml-auto">Soon</Badge>}
      </span>
    );
  }

  const active = isActive(pathname, item.href);

  return (
    <Link
      href={item.href}
      className={cn(
        "flex items-center gap-2 rounded-lg text-sm font-medium transition-colors",
        compact ? "shrink-0 px-3 py-2" : "px-3 py-2",
        active
          ? "bg-emerald-50 text-emerald-700"
          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      )}
    >
      <Icon size={16} />
      {item.label}
    </Link>
  );
}

export function AppNav({
  shopName,
  userName,
  role,
}: {
  shopName: string;
  userName: string;
  role: string;
}) {
  const pathname = usePathname();
  const navSections =
    role === "SUPER_ADMIN"
      ? [...sections, { title: "Platform", items: [{ href: "/admin", label: "Shops", icon: Building2 }] }]
      : sections;
  const allItems = navSections.flatMap((section) => section.items);

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <Boxes size={18} />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block text-sm font-semibold text-slate-900">
              HissaabBook
            </span>
            <span className="block truncate text-xs text-slate-500">
              {shopName}
            </span>
          </span>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          {navSections.map((section) => (
            <div key={section.title}>
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {section.title}
              </p>
              <div className="space-y-0.5">
                {section.items.map((item) => (
                  <NavLink key={item.href} item={item} pathname={pathname} />
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-200 p-3">
          <p className="mb-2 px-2 text-xs text-slate-500">
            {userName} Â· {role}
          </p>
          <form action={logout}>
            <Button variant="ghost" type="submit" className="w-full justify-start">
              <LogOut size={16} />
              Sign out
            </Button>
          </form>
        </div>
      </aside>

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white md:hidden">
        <div className="flex h-14 items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-600 text-white">
              <Boxes size={16} />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-semibold text-slate-900">HissaabBook</p>
              <p className="max-w-[10rem] truncate text-xs text-slate-500">
                {shopName}
              </p>
            </div>
          </div>
          <form action={logout}>
            <Button variant="ghost" type="submit" aria-label="Sign out">
              <LogOut size={16} />
            </Button>
          </form>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2">
          {allItems.map((item) => (
            <NavLink
              key={item.href}
              item={item}
              pathname={pathname}
              compact
            />
          ))}
        </nav>
      </header>
    </>
  );
}




