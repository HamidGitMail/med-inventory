import Link from "next/link";
import { FileText, Package, Receipt, Search, Users } from "lucide-react";

import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { requireSession } from "@/lib/auth";
import { globalSearch, type SearchRow } from "@/lib/procedures";

export const instant = false;

const kindMeta: Record<
  string,
  { label: string; href: (id: string) => string; icon: typeof Package; tone: string }
> = {
  account: { label: "Accounts", href: (id) => `/accounts?edit=${id}`, icon: Users, tone: "bg-emerald-50 text-emerald-700" },
  item: { label: "Items", href: (id) => `/items?edit=${id}`, icon: Package, tone: "bg-sky-50 text-sky-700" },
  invoice: { label: "Invoices", href: (id) => `/invoices?edit=${id}`, icon: FileText, tone: "bg-teal-50 text-teal-700" },
  bill: { label: "Bills", href: (id) => `/bills?edit=${id}`, icon: Receipt, tone: "bg-amber-50 text-amber-700" },
};

const order = ["account", "item", "invoice", "bill"];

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
  const { q = "" } = await searchParams;
  const query = q.trim();
  const rows = query.length >= 2 ? await globalSearch(session.shopId, query) : [];
  const groups = groupRows(rows);

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Search</h1>
        <p className="mt-1 text-sm text-slate-500">
          Find accounts, items, invoices and bills by name, code, number, phone or barcode.
        </p>
      </div>

      <form method="get" action="/search" role="search" className="flex gap-2">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            name="q"
            defaultValue={query}
            autoFocus
            placeholder="Type at least 2 characters…"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
          />
        </div>
        <button
          type="submit"
          className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
        >
          Search
        </button>
      </form>

      {!query ? (
        <p className="text-sm text-slate-500">Enter a search term to begin.</p>
      ) : query.length < 2 ? (
        <p className="text-sm text-slate-500">Type at least 2 characters.</p>
      ) : rows.length === 0 ? (
        <Card>
          <CardBody>
            <p className="text-sm text-slate-600">No matches for “{query}”.</p>
          </CardBody>
        </Card>
      ) : (
        <div className="space-y-4">
          {groups.map(([kind, items]) => {
            const meta = kindMeta[kind];
            if (!meta) return null;
            const Icon = meta.icon;
            return (
              <Card key={kind}>
                <CardHeader className="flex items-center justify-between gap-3">
                  <CardTitle>{meta.label}</CardTitle>
                  <span className="text-xs font-medium text-slate-400">{items.length}</span>
                </CardHeader>
                <CardBody className="p-0">
                  <ul className="divide-y divide-slate-100">
                    {items.map((row) => (
                      <li key={`${kind}-${row.id}`}>
                        <Link
                          href={meta.href(row.id)}
                          className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-slate-50/70"
                        >
                          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${meta.tone}`}>
                            <Icon size={17} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-slate-900">{row.label}</span>
                            {row.detail ? (
                              <span className="block truncate text-xs text-slate-500">{row.detail}</span>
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
