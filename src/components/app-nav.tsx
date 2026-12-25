"use client";

import Link from"next/link";
import { usePathname } from"next/navigation";
import { useState } from"react";
import {
 ArrowLeftRight,
 Boxes,
 Building2,
 CalendarCheck,
 ChevronLeft,
 ChevronRight,
 FileText,
 FolderTree,
 History,
 LayoutDashboard,
 KeyRound,
 LogOut,
 Package,
 PieChart,
 Receipt,
 Repeat2,
 Search,
 Settings,
 UserRound,
 Users,
 Wallet,
 BookOpen,
 HelpCircle,
 type LucideIcon,
} from"lucide-react";

import { logout } from"@/app/(app)/actions";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Badge } from"@/components/ui/badge";
import { KeyboardShortcuts, ShortcutHint } from"@/components/ui/keyboard-shortcuts";
import { MobileDrawer } from"@/components/ui/mobile-drawer";
import { NotificationBell, type Alert } from"@/components/ui/notification-bell";
import { useHelp } from"@/components/help/help-context";
import { useLabels } from"@/components/labels-context";
import { cn } from"@/lib/utils";

type NavItem = {
 href: string;
 label: string;
 icon: LucideIcon;
 module?: string;
 soon?: boolean;
};

type NavSection = { title: string; items: NavItem[] };

type Crumb = { label: string; href?: string };

const sections: NavSection[] = [
 {
 title:"Core",
 items: [
 { href:"/dashboard", label:"Dashboard", icon: LayoutDashboard, module:"DASHBOARD" },
 { href:"/items", label:"Items", icon: Package, module:"ITEMS" },
 { href:"/groups", label:"Groups", icon: FolderTree, module:"GROUPS" },
 { href:"/accounts", label:"Accounts", icon: Users, module:"ACCOUNTS" },
 ],
 },
 {
 title:"Sales",
 items: [
 { href:"/invoices", label:"Invoices", icon: FileText, module:"INVOICES" },
 { href:"/credit-notes", label:"Credit notes", icon: FileText, module:"CREDIT_NOTES" },
 ],
 },
 {
 title:"Purchases",
 items: [
 { href:"/bills", label:"Bills", icon: Receipt, module:"BILLS" },
 { href:"/distributor-credit-notes", label:"Dist. credit notes", icon: Receipt, module:"DIST_CREDIT_NOTES" },
 { href:"/stock", label:"Stock", icon: Boxes, module:"STOCK" },
 ],
 },
 {
 title:"Finance",
 items: [
 { href:"/payments", label:"Payments", icon: Wallet, module:"PAYMENTS" },
 { href:"/retainers", label:"Retainers", icon: Wallet, module:"RETAINERS" },
 { href:"/credits", label:"Credits", icon: Wallet, module:"CREDITS" },
 { href:"/expenses", label:"Expenses", icon: Receipt, module:"EXPENSES" },
 { href:"/day-close", label:"Day close", icon: CalendarCheck, module:"EXPENSES" },
 ],
 },
 {
 title:"Insights",
 items: [
 { href:"/history", label:"History", icon: History, module:"REPORTS" },
 { href:"/reports", label:"Reports", icon: PieChart, module:"REPORTS" },
 { href:"/labels", label:"Labels", icon: Boxes, module:"LABELS" },
 ],
 },
 {
 title:"Setup",
 items: [
 { href:"/data-transfer", label:"Data Transfer", icon: ArrowLeftRight, module:"DATA_TRANSFER" },
 { href:"/users", label:"Users", icon: UserRound, module:"USERS" },
 { href:"/settings", label:"Settings", icon: Settings, module:"SETTINGS" },
 { href:"/help", label:"Help Center", icon: BookOpen },
 ],
 },
];

function navSectionsFor(access: Record<string, number>, isSuperAdmin: boolean, labelOverrides?: Record<string, string>): NavSection[] {
 const canRead = (mod?: string) => !mod || isSuperAdmin || ((access[mod] ?? 0) & 1) === 1;
 const applyLabel = (item: NavItem) => labelOverrides?.[item.href] ? { ...item, label: labelOverrides[item.href] } : item;
 const shopSections = sections
 .map((section) => ({ ...section, items: section.items.filter((item) => canRead(item.module)).map(applyLabel) }))
 .filter((section) => section.items.length > 0);

 return isSuperAdmin
 ? [
 ...shopSections,
 {
 title:"Platform",
 items: [
 { href:"/admin", label:"Shops", icon: Building2 },
 { href:"/roles", label:"Roles", icon: KeyRound },
 ],
 },
 ]
 : shopSections;
}

function isActive(pathname: string, href: string) {
 return pathname === href || pathname.startsWith(`${href}/`);
}

function breadcrumbsFor(pathname: string, navSections: NavSection[]): Crumb[] {
 const crumbs: Crumb[] = [{ label:"Home", href:"/dashboard" }];
 for (const section of navSections) {
 const item = section.items.find((entry) => isActive(pathname, entry.href));
 if (item && item.href !=="/dashboard") {
 crumbs.push({ label: section.title }, { label: item.label, href: item.href });
 }
 }
 return crumbs;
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
 ?"bg-[var(--color-teal)] text-white"
 :"bg-[var(--surface)] text-[var(--text)] ring-1 ring-inset ring-[var(--border)] hover:text-[var(--text)]"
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
"flex cursor-not-allowed items-center gap-3 rounded-lg px-2.5 py-2 text-sm text-[var(--text-muted)]",
 collapsed &&"mx-auto h-10 w-10 justify-center p-0"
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
"flex items-center gap-3 rounded-[10px] text-[13px] font-medium transition-colors",
 collapsed ?"mx-auto h-10 w-10 justify-center" :"px-2.5 py-2",
 active
 ?"bg-[var(--sn-active-bg,#D5EBD2)] text-[var(--sn-active-ink,#1D4A2A)]"
 :"text-[var(--text)] hover:bg-[var(--row-hover)]"
 )}
 >
 <Icon
 size={17}
 className={cn("shrink-0", active ?"text-[var(--sn-active-ink,#1D4A2A)]" :"text-[var(--text-muted)]")}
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
 className="flex flex-wrap items-center gap-1.5 text-[13px] text-[var(--text-muted)]"
 >
 {crumbs.map((crumb, index) => {
 const current = index === crumbs.length - 1;
 return (
 <span key={`${index}-${crumb.label}`} className="flex items-center gap-1.5">
 {index > 0 ? <ChevronRight size={14} className="text-[var(--text-muted)]" /> : null}
 {crumb.href && !current ? (
 <Link href={crumb.href} className="transition-colors hover:text-[var(--text)]">
 {crumb.label}
 </Link>
 ) : (
 <span
 aria-current={current ?"page" : undefined}
 className={current ?"font-medium text-[var(--text)]" : undefined}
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
 roleName,
 moduleAccess,
 isSuperAdmin,
 multiShop,
 collapsed,
 onToggle,
 alerts = [],
}: {
 shopName: string;
 userName: string;
 roleName: string;
 moduleAccess: Record<string, number>;
 isSuperAdmin: boolean;
 multiShop: boolean;
 collapsed: boolean;
 onToggle: () => void;
 alerts?: Alert[];
}) {
 const pathname = usePathname();
 const labels = useLabels();
 const labelOverrides = { "/items": labels.ITEM + "s" };
 const navSections = navSectionsFor(moduleAccess, isSuperAdmin, labelOverrides);
 const allItems = navSections.flatMap((section) => section.items);
 const initials = userName.slice(0, 2).toUpperCase();
 const toggleLabel = collapsed ?"Expand sidebar" :"Collapse sidebar";

 return (
 <>
 <aside
 className={cn(
"fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-[var(--border)] bg-[var(--surface)] transition-[width] duration-200 md:flex",
"",
 collapsed ?"w-20" :"w-64"
 )}
 >
 <div
 className={cn(
"flex shrink-0 items-center gap-3 px-4 py-5",
 collapsed &&"flex-col"
 )}
 >
 <span className="brand-mark grid h-10 w-10 shrink-0 place-items-center rounded-[var(--radius-sm)]">
 <Boxes size={19} />
 </span>
 {!collapsed && (
 <span className="min-w-0 flex-1 leading-tight">
 <span className="block font-heading text-[15px] font-semibold tracking-tight text-[var(--text)]">
 HissaabBook
 </span>
 <span className="block truncate text-xs text-[var(--text-muted)]">
 {shopName}
 </span>
 </span>
 )}
 <button
 type="button"
 onClick={onToggle}
 aria-label={toggleLabel}
 title={toggleLabel}
 className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] text-[var(--text-muted)] transition-colors hover:bg-[var(--row-hover)] hover:text-[var(--text)]"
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
 className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--text)] placeholder:text-[var(--text-faint)] focus:border-[var(--color-teal)] focus:outline-none focus:ring-1 focus:ring-[var(--color-teal)]"
 />
 </form>
 )}

 <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
 {navSections.map((section) => (
 <div key={section.title}>
 <p
 className={cn(
"mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[.08em] text-[var(--text-muted)]",
 collapsed &&"sr-only"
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

 <div className="shrink-0 border-t border-[rgba(31,42,36,.08)] p-3">
 <div className={cn("flex items-center gap-3", collapsed &&"flex-col")}>
 <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#D3ECEB] text-xs font-semibold text-[#1A6E66]">
 {initials}
 </span>
 {!collapsed && (
 <span className="min-w-0 flex-1 leading-tight">
 <span className="block truncate text-[13px] font-semibold text-[var(--text)]">
 {userName}
 </span>
 <span className="block truncate text-[11.5px] text-[var(--text-muted)]">
 {roleName}
 </span>
 </span>
 )}
 {multiShop ? (
 <Link
 href={isSuperAdmin ? "/admin" : "/shop-picker"}
 aria-label="Switch shop"
 title="Switch shop"
 className="grid h-8 w-8 place-items-center rounded-[10px] text-[var(--text-muted)] transition-colors hover:bg-[var(--row-hover)] hover:text-[var(--text)]"
 >
 <Repeat2 size={16} />
 </Link>
 ) : null}
 <form action={logout}>
 <ConfirmSubmit
 message="Are you sure you want to log out?"
 title="Confirm logout"
 confirmLabel="Log out"
 cancelLabel="Stay signed in"
 tone="primary"
 className="grid h-8 w-8 place-items-center rounded-[10px] text-[var(--text-muted)] transition-colors hover:bg-[#FCECEC] hover:text-[var(--color-coral)]"
 >
 <span className="sr-only">Sign out</span>
 <LogOut size={16} aria-hidden />
 </ConfirmSubmit>
 </form>
 </div>
 </div>
 </aside>

 <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface-raised)] md:hidden">
 <div className="flex h-16 items-center justify-between px-4">
 <div className="flex items-center gap-2.5">
 <span className="brand-mark grid h-9 w-9 place-items-center rounded-[var(--radius-sm)]">
 <Boxes size={17} />
 </span>
 <div className="leading-tight">
 <p className="font-heading text-sm font-semibold tracking-tight text-[var(--text)]">
 HissaabBook
 </p>
 <p className="max-w-[10rem] truncate text-xs text-[var(--text-muted)]">
 {shopName}
 </p>
 </div>
 </div>
 <div className="flex items-center gap-1">
 <Link
 href="/search"
 aria-label="Search"
 className="grid h-9 w-9 place-items-center rounded-[10px] text-[var(--text-muted)] transition-colors hover:bg-[var(--row-hover)] hover:text-[var(--text)]"
 >
 <Search size={16} />
 </Link>
 <HelpButton />
 <NotificationBell alerts={alerts} />
 <MobileDrawer>
 <div className="space-y-5">
 {navSections.map((section) => (
 <div key={section.title}>
 <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[.08em] text-[var(--text-muted)]">{section.title}</p>
 <div className="space-y-0.5">
 {section.items.map((item) => (
 <NavLink key={item.href} item={item} pathname={pathname} />
 ))}
 </div>
 </div>
 ))}
 </div>
 <div className="mt-6 border-t border-[var(--border)] pt-4">
 <Link href="/account" className="flex items-center gap-3 rounded-[10px] px-2.5 py-2 text-[13px] font-medium text-[var(--text)] hover:bg-[var(--row-hover)]">
 <KeyRound size={17} className="text-[var(--text-muted)]" /> My account
 </Link>
 <form action={logout}>
 <ConfirmSubmit
 message="Are you sure you want to log out?"
 title="Confirm logout"
 confirmLabel="Log out"
 cancelLabel="Stay signed in"
 tone="primary"
 className="flex w-full items-center gap-3 rounded-[10px] px-2.5 py-2 text-[13px] font-medium text-[var(--color-coral)] hover:bg-[#FCECEC]"
 >
 <LogOut size={17} /> Sign out
 </ConfirmSubmit>
 </form>
 </div>
 </MobileDrawer>
 </div>
 </div>
 </header>
 </>
 );
}

function HelpButton() {
 const { toggle } = useHelp();
 return (
 <button
 type="button"
 onClick={toggle}
 aria-label="Help (F1)"
 title="Help (F1)"
 className="grid h-8 w-8 place-items-center rounded-[10px] text-[var(--text-muted)] transition-colors hover:bg-[var(--row-hover)] hover:text-[var(--color-teal)]"
 >
 <HelpCircle size={16} />
 </button>
 );
}

function TopBar({
 crumbs,
 userName,
 alerts,
 collapsed,
}: {
 crumbs: Crumb[];
 userName: string;
 alerts: Alert[];
 collapsed: boolean;
}) {
 const initials = userName.slice(0, 2).toUpperCase();
 return (
 <header
 className={cn(
"sticky top-0 z-30 hidden h-14 items-center gap-4 border-b border-[var(--border)] bg-[var(--surface)] px-6 transition-[padding] duration-200 md:flex",
 collapsed ? "md:pl-[calc(5rem+1.5rem)]" : "md:pl-[calc(16rem+1.5rem)]"
 )}
 >
 <Breadcrumbs crumbs={crumbs} />

 <div className="ml-auto flex items-center gap-1">
 <form action="/search" role="search" className="relative mr-1">
 <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-faint)]" />
 <input
 name="q"
 type="search"
 placeholder="Search…"
 className="h-8 w-44 rounded-full border border-[var(--border)] bg-[var(--surface-alt)] pl-8 pr-3 text-[12px] text-[var(--text)] placeholder:text-[var(--text-faint)] focus:border-[var(--color-teal)] focus:outline-none focus:ring-1 focus:ring-[var(--color-teal)] focus:w-64 transition-all"
 />
 <ShortcutHint />
 </form>
 <HelpButton />
 <NotificationBell alerts={alerts} />
 <Link
 href="/account"
 title="My account"
 className="ml-1 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#D3ECEB] text-xs font-semibold text-[#1A6E66] transition-shadow hover:ring-2 hover:ring-[var(--color-teal)]/30"
 >
 {initials}
 </Link>
 </div>
 </header>
 );
}

export function AppShell({
 shopName,
 userName,
 roleName,
 moduleAccess,
 isSuperAdmin,
 multiShop = false,
 alerts = [],
 children,
}: {
 shopName: string;
 userName: string;
 roleName: string;
 moduleAccess: Record<string, number>;
 isSuperAdmin: boolean;
 multiShop?: boolean;
 alerts?: Alert[];
 children: React.ReactNode;
}) {
 const pathname = usePathname();
 const [collapsed, setCollapsed] = useState(false);
 const labels = useLabels();
 const labelOverrides = { "/items": labels.ITEM + "s" };
 const crumbs = breadcrumbsFor(pathname, navSectionsFor(moduleAccess, isSuperAdmin, labelOverrides));

 return (
 <>
 <KeyboardShortcuts />
 <AppNav
 shopName={shopName}
 userName={userName}
 roleName={roleName}
 moduleAccess={moduleAccess}
 isSuperAdmin={isSuperAdmin}
 multiShop={multiShop}
 collapsed={collapsed}
 onToggle={() => setCollapsed((value) => !value)}
 alerts={alerts}
 />
 <TopBar crumbs={crumbs} userName={userName} alerts={alerts} collapsed={collapsed} />
 <main
 className={cn(
"transition-[padding] duration-300",
 collapsed ?"md:pl-20" :"md:pl-64"
 )}
 >
 <div className="mx-auto w-full max-w-[1600px] px-4 py-5 sm:px-6 lg:px-8">
 {children}
 </div>
 </main>
 </>
 );
}

