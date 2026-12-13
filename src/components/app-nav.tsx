"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Boxes,
  Building2,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderTree,
  LayoutDashboard,
  KeyRound,
  LogOut,
  Package,
  PieChart,
  Receipt,
  Search,
  Settings,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { logout } from "@/app/(app)/actions";
import { Badge } from "@/components/ui/badge";
import { KeyboardShortcuts, ShortcutHint } from "@/components/ui/keyboard-shortcuts";
import { MobileDrawer } from "@/components/ui/mobile-drawer";
import { NotificationBell, type Alert } from "@/components/ui/notification-bell";
import { cn } from "@/lib/utils";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  soon?: boolean;
};

type NavSection = { title: string; items: NavItem[] };

type Crumb = { label: string; href?: string };

const sections: NavSection[] = [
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
      { href: "/credit-notes", label: "Credit notes", icon: FileText },
    ],
  },
  {
    title: "Purchases",
    items: [
      { href: "/bills", label: "Bills", icon: Receipt },
      { href: "/distributor-credit-notes", label: "Dist. credit notes", icon: Receipt },
      { href: "/stock", label: "Stock", icon: Boxes },
    ],
  },
  {
    title: "Finance",
    items: [
      { href: "/payments", label: "Payments", icon: Wallet },
      { href: "/retainers", label: "Retainers", icon: Wallet },
      { href: "/credits", label: "Credits", icon: Wallet },
      { href: "/expenses", label: "Expenses", icon: Receipt },
    ],
  },
  {
    title: "Insights",
    items: [
      { href: "/reports", label: "Reports", icon: PieChart },
      { href: "/labels", label: "Labels", icon: Boxes },
    ],
  },
  {
    title: "Setup",
    items: [{ href: "/settings", label: "Settings", icon: Settings }],
  },
];

function navSectionsFor(role: string): NavSection[] {
  const shopSections =
    role === "STAFF"
      ? sections
          .map((section) => ({ ...section, items: section.items.filter((item) => item.href !== "/settings") }))
          .filter((section) => section.items.length > 0)
      : sections;

  return role === "SUPER_ADMIN"
    ? [
        ...shopSections,
        {
          title: "Platform",
          items: [{ href: "/admin", label: "Shops", icon: Building2 }],
        },
      ]
    : shopSections;
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function breadcrumbsFor(pathname: string, navSections: NavSection[]): Crumb[] {
  const crumbs: Crumb[] = [{ label: "Home", href: "/dashboard" }];
  for (const section of navSections) {
    const item = section.items.find((entry) => isActive(pathname, entry.href));
    if (item && item.href !== "/dashboard") {
      crumbs.push({ label: section.title }, { label: item.label, href: item.href });
    }
  }
  return crumbs;
}

function roleLabel(role: string) {
  const labels: Record<string, string> = {
    SUPER_ADMIN: "Super admin",
    OWNER: "Owner",
    ADMIN: "Admin",
    STAFF: "Staff",
  };
  return labels[role] ?? role.replaceAll("_", " ").toLowerCase();
}

function NavLink({
  item,
  pathname,
  collapsed = false,
  compact = false,
}: {
  item: NavItem;
  pathname: string;
  collapsed?: boolean;
  compact?: boolean;
}) {
  const Icon = item.icon;
  const active = !item.soon && isActive(pathname, item.href);

  if (compact) {
    return (
      <Link
        href={item.href}
        className={cn(
          "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
          active
            ? "bg-emerald-700 text-white"
            : "bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:text-slate-900"
        )}
      >
        <Icon size={14} />
        {item.label}
      </Link>
    );
  }

  if (item.soon) {
    return (
      <span
        className={cn(
          "flex cursor-not-allowed items-center gap-3 rounded-lg px-2.5 py-2 text-sm text-slate-400",
          collapsed && "mx-auto h-10 w-10 justify-center p-0"
        )}
        title="Coming next"
      >
        <Icon size={17} />
        {!collapsed && item.label}
        {!collapsed && <Badge className="ml-auto">Soon</Badge>}
      </span>
    );
  }

  return (
    <Link
      href={item.href}
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={cn(
        "flex items-center gap-3 rounded-lg text-sm font-medium transition-colors",
        collapsed ? "mx-auto h-10 w-10 justify-center" : "px-2.5 py-2",
        active
          ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
      )}
    >
      <Icon
        size={17}
        className={cn("shrink-0", active ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400 dark:text-slate-500")}
      />
      {!collapsed && item.label}
    </Link>
  );
}

function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  if (crumbs.length < 2) return null;
  return (
    <nav
      aria-label="Breadcrumb"
      className="hidden flex-wrap items-center gap-1.5 px-4 pt-5 text-sm text-slate-500 sm:px-6 md:flex lg:px-8"
    >
      {crumbs.map((crumb, index) => {
        const current = index === crumbs.length - 1;
        return (
          <span key={`${index}-${crumb.label}`} className="flex items-center gap-1.5">
            {index > 0 ? <ChevronRight size={14} className="text-slate-300" /> : null}
            {crumb.href && !current ? (
              <Link href={crumb.href} className="transition-colors hover:text-slate-900">
                {crumb.label}
              </Link>
            ) : (
              <span
                aria-current={current ? "page" : undefined}
                className={current ? "font-medium text-slate-900" : undefined}
              >
                {crumb.label}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

function AppNav({
  shopName,
  userName,
  role,
  collapsed,
  onToggle,
  alerts = [],
}: {
  shopName: string;
  userName: string;
  role: string;
  collapsed: boolean;
  onToggle: () => void;
  alerts?: Alert[];
}) {
  const pathname = usePathname();
  const navSections = navSectionsFor(role);
  const allItems = navSections.flatMap((section) => section.items);
  const initials = userName.slice(0, 2).toUpperCase();
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";

  return (
    <>
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-slate-200 bg-white transition-[width] duration-300 md:flex",
          "dark:border-slate-700 dark:bg-slate-900",
          collapsed ? "w-20" : "w-64"
        )}
      >
        <div
          className={cn(
            "flex shrink-0 items-center gap-3 px-4 py-5",
            collapsed && "flex-col"
          )}
        >
          <span className="brand-mark grid h-10 w-10 shrink-0 place-items-center rounded-xl">
            <Boxes size={19} />
          </span>
          {!collapsed && (
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
                HissaabBook
              </span>
              <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                {shopName}
              </span>
            </span>
          )}
          <button
            type="button"
            onClick={onToggle}
            aria-label={toggleLabel}
            title={toggleLabel}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>

        {collapsed ? null : (
          <form action="/search" role="search" className="px-3 pb-3">
            <label htmlFor="global-search" className="sr-only">
              Search the shop
            </label>
            <input
              id="global-search"
              name="q"
              type="search"
              placeholder="Search accounts, items, invoices…"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:placeholder:text-slate-500 dark:focus:bg-slate-700"
            />
          </form>
        )}

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
          {navSections.map((section) => (
            <div key={section.title}>
              <p
                className={cn(
                  "mb-1.5 px-2.5 text-xs font-medium text-slate-400 dark:text-slate-500",
                  collapsed && "sr-only"
                )}
              >
                {section.title}
              </p>
              <div className="space-y-0.5">
                {section.items.map((item) => (
                  <NavLink
                    key={item.href}
                    item={item}
                    pathname={pathname}
                    collapsed={collapsed}
                  />
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-slate-200 p-3 dark:border-slate-700">
          {!collapsed && <div className="mb-2 flex justify-end"><NotificationBell alerts={alerts} /></div>}
          <div className={cn("flex items-center gap-3", collapsed && "flex-col")}>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
              {initials}
            </span>
            {!collapsed && (
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-sm font-medium text-slate-900 dark:text-white">
                  {userName}
                </span>
                <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                  {roleLabel(role)}
                </span>
              </span>
            )}
            <Link
              href="/account"
              aria-label="My account"
              title="My account"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-white"
            >
              <KeyRound size={16} />
            </Link>
            <form action={logout}>
              <button
                type="submit"
                aria-label="Sign out"
                title="Sign out"
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-900/20"
              >
                <LogOut size={16} />
              </button>
            </form>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white md:hidden dark:border-slate-700 dark:bg-slate-900">
        <div className="flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <span className="brand-mark grid h-9 w-9 place-items-center rounded-xl">
              <Boxes size={17} />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
                HissaabBook
              </p>
              <p className="max-w-[10rem] truncate text-xs text-slate-500 dark:text-slate-400">
                {shopName}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Link
              href="/search"
              aria-label="Search"
              className="grid h-9 w-9 place-items-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
            >
              <Search size={16} />
            </Link>
            <NotificationBell alerts={alerts} />
            <MobileDrawer>
              <div className="space-y-5">
                {navSections.map((section) => (
                  <div key={section.title}>
                    <p className="mb-1.5 px-2.5 text-xs font-medium text-slate-400">{section.title}</p>
                    <div className="space-y-0.5">
                      {section.items.map((item) => (
                        <NavLink key={item.href} item={item} pathname={pathname} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-700">
                <Link href="/account" className="flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">
                  <KeyRound size={17} className="text-slate-400" /> My account
                </Link>
                <form action={logout}>
                  <button type="submit" className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20">
                    <LogOut size={17} /> Sign out
                  </button>
                </form>
              </div>
            </MobileDrawer>
          </div>
        </div>
      </header>
    </>
  );
}

export function AppShell({
  shopName,
  userName,
  role,
  alerts = [],
  children,
}: {
  shopName: string;
  userName: string;
  role: string;
  alerts?: Alert[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const crumbs = breadcrumbsFor(pathname, navSectionsFor(role));

  return (
    <>
      <KeyboardShortcuts />
      <AppNav
        shopName={shopName}
        userName={userName}
        role={role}
        collapsed={collapsed}
        onToggle={() => setCollapsed((value) => !value)}
        alerts={alerts}
      />
      <main
        className={cn(
          "transition-[padding] duration-300",
          collapsed ? "md:pl-20" : "md:pl-64"
        )}
      >
        <div className="mx-auto w-full max-w-[1600px]">
          <Breadcrumbs crumbs={crumbs} />
          {children}
        </div>
      </main>
    </>
  );
}

