import Link from "next/link";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/form-controls";

const domains = [
  { value: "", label: "All" },
  { value: "ITEM", label: "Item" },
  { value: "CUSTOMER", label: "Customer" },
  { value: "DISTRIBUTOR", label: "Distributor" },
] as const;

export function GroupFilters({ q, domain }: { q: string; domain: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <form method="get" className="relative w-56">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
        {domain ? <input type="hidden" name="domain" value={domain} /> : null}
        <Input name="q" defaultValue={q} placeholder="Search groups..." className="pl-9" />
      </form>
      <div className="flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
        {domains.map((d) => (
          <Link
            key={d.value}
            href={`/groups${d.value ? `?domain=${d.value}` : ""}${q ? `${d.value ? "&" : "?"}q=${encodeURIComponent(q)}` : ""}`}
            className={
              domain === d.value
                ? "rounded-md bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text)] shadow-card"
                : "rounded-md px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
            }
          >
            {d.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
