import Link from"next/link";
import { FileText, Package, Receipt, Search, Users } from"lucide-react";

import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { requireSession } from"@/lib/auth";
import { getLabelMap, globalSearch, type SearchRow } from"@/lib/procedures";

export const instant = false;

function buildKindMeta(itemLabel: string) {
 return {
 account: { label:"Accounts", href: (id: string) => `/accounts?edit=${id}`, icon: Users, tone:"bg-[var(--color-teal)]/10 text-[var(--color-teal)]" },
 item: { label: itemLabel + "s", href: (id: string) => `/items?edit=${id}`, icon: Package, tone:"bg-sky-50 text-sky-700" },
 invoice: { label:"Invoices", href: (id: string) => `/invoices?edit=${id}`, icon: FileText, tone:"bg-teal-50 text-teal-700" },
 bill: { label:"Bills", href: (id: string) => `/bills?edit=${id}`, icon: Receipt, tone:"bg-amber-50 text-amber-700" },
 } as Record<string, { label: string; href: (id: string) => string; icon: typeof Package; tone: string }>;
}

const order = ["account","item","invoice","bill"];

function groupRows(rows: SearchRow[]) {
 const groups = new Map<string, SearchRow[]>();
 for (const row of rows) {
 const list = groups.get(row.kind) ?? [];
 list.push(row);
 groups.set(row.kind, list);
 }
 return [...groups.entries()].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
}

export default async function SearchPage({
 searchParams,
}: {
 searchParams: Promise<{ q?: string }>;
}) {
 const session = await requireSession();
 const { q ="" } = await searchParams;
 const query = q.trim();
 const [rows, cl] = await Promise.all([
 query.length >= 2 ? globalSearch(session.shopId, query) : Promise.resolve([]),
 getLabelMap(session.shopId),
 ]);
 const groups = groupRows(rows);
 const kindMeta = buildKindMeta(cl.ITEM);

 return (
 <div className="mx-auto max-w-3xl space-y-6">
 <div>
 <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Search</h1>
 <p className="mt-1 text-sm text-[var(--text-muted)]">
 Find accounts, {cl.ITEM.toLowerCase()}s, invoices and bills by name, code, number, phone or barcode.
 </p>
 </div>

 <form method="get" action="/search" role="search" className="flex gap-2" data-guide="search-form">
 <div className="relative flex-1">
 <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
 <input
 type="search"
 name="q"
 defaultValue={query}
 autoFocus
 placeholder="Type at least 2 characters…"
 className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] py-2.5 pl-9 pr-3 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--color-teal)] focus:outline-none focus:ring-4 focus:ring-[var(--color-teal)]"
 />
 </div>
 <button
 type="submit"
 className="rounded-[var(--radius-sm)] bg-[var(--color-teal)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--color-teal-light)]"
 >
 Search
 </button>
 </form>

 {!query ? (
 <p className="text-sm text-[var(--text-muted)]">Enter a search term to begin.</p>
 ) : query.length < 2 ? (
 <p className="text-sm text-[var(--text-muted)]">Type at least 2 characters.</p>
 ) : rows.length === 0 ? (
 <Card>
 <CardBody>
 <p className="text-sm text-[var(--text)]">No matches for “{query}”.</p>
 </CardBody>
 </Card>
 ) : (
 <div className="space-y-4" data-guide="search-results">
 {groups.map(([kind, items]) => {
 const meta = kindMeta[kind];
 if (!meta) return null;
 const Icon = meta.icon;
 return (
 <Card key={kind}>
 <CardHeader className="flex items-center justify-between gap-3">
 <CardTitle>{meta.label}</CardTitle>
 <span className="text-xs font-medium text-[var(--text-muted)]">{items.length}</span>
 </CardHeader>
 <CardBody className="p-0">
 <ul className="max-h-[calc(100vh-320px)] overflow-y-auto divide-y divide-[var(--border)]">
 {items.map((row) => (
 <li key={`${kind}-${row.id}`}>
 <Link
 href={meta.href(row.id)}
 className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-[var(--surface)]"
 >
 <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] ${meta.tone}`}>
 <Icon size={17} />
 </span>
 <span className="min-w-0 flex-1">
 <span className="block truncate text-sm font-semibold text-[var(--text)]">{row.label}</span>
 {row.detail ? (
 <span className="block truncate text-xs text-[var(--text-muted)]">{row.detail}</span>
 ) : null}
 </span>
 </Link>
 </li>
 ))}
 </ul>
 </CardBody>
 </Card>
 );
 })}
 </div>
 )}
 </div>
 );
}
