"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useRef } from "react";

const domains = [
  { value: "", label: "All" },
  { value: "ITEM", label: "Item" },
  { value: "CUSTOMER", label: "Customer" },
  { value: "DISTRIBUTOR", label: "Distributor" },
] as const;

export function GroupFilters({ q, domain }: { q: string; domain: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const timerRef = useRef<ReturnType<typeof setTimeout>>(null);

  function navigate(search: string, dom: string) {
    const params = new URLSearchParams(sp.toString());
    if (search) params.set("q", search);
    else params.delete("q");
    if (dom) params.set("domain", dom);
    else params.delete("domain");
    params.delete("edit");
    router.replace(`/groups?${params.toString()}`);
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <input
        type="search"
        defaultValue={q}
        placeholder="Search groups..."
        onChange={(e) => {
          if (timerRef.current) clearTimeout(timerRef.current);
          const val = e.target.value;
          timerRef.current = setTimeout(() => navigate(val, domain), 300);
        }}
        className="h-9 w-56 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-none"
      />
      <div className="flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
        {domains.map((d) => (
          <button
            key={d.value}
            onClick={() => navigate(q, d.value)}
            className={
              domain === d.value
                ? "rounded-md bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text)] shadow-card"
                : "rounded-md px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
            }
          >
            {d.label}
          </button>
        ))}
      </div>
    </div>
  );
}
