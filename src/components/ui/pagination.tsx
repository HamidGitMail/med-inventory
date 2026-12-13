"use client";

import Link from"next/link";
import { ChevronLeft, ChevronRight } from"lucide-react";

import { cn } from"@/lib/utils";

export function Pagination({
 page,
 pageSize,
 total,
 buildHref,
}: {
 page: number;
 pageSize: number;
 total: number;
 buildHref: (page: number) => string;
}) {
 const totalPages = Math.max(1, Math.ceil(total / pageSize));
 if (totalPages <= 1) return null;

 const range: (number |"…")[] = [];
 for (let i = 1; i <= totalPages; i++) {
 if (i === 1 || i === totalPages || (i >= page - 1 && i <= page + 1)) {
 range.push(i);
 } else if (range[range.length - 1] !=="…") {
 range.push("…");
 }
 }

 return (
 <nav aria-label="Pagination" className="flex items-center justify-between gap-4 px-1 pt-4">
 <p className="text-xs text-[var(--text-muted)]">
 {total} result{total === 1 ?"" :"s"} · page {page} of {totalPages}
 </p>
 <div className="flex items-center gap-1">
 {page > 1 ? (
 <Link
 href={buildHref(page - 1)}
 className="grid h-8 w-8 place-items-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
 aria-label="Previous page"
 >
 <ChevronLeft size={15} />
 </Link>
 ) : (
 <span className="grid h-8 w-8 place-items-center rounded-lg text-[var(--text-muted)]">
 <ChevronLeft size={15} />
 </span>
 )}
 {range.map((item, i) =>
 item ==="…" ? (
 <span key={`gap-${i}`} className="px-1 text-xs text-[var(--text-muted)]">…</span>
 ) : (
 <Link
 key={item}
 href={buildHref(item)}
 aria-current={item === page ?"page" : undefined}
 className={cn(
"grid h-8 min-w-8 place-items-center rounded-lg px-2 text-xs font-semibold transition-colors",
 item === page
 ?"bg-[var(--color-teal)] text-white"
 :"text-[var(--text)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
 )}
 >
 {item}
 </Link>
 )
 )}
 {page < totalPages ? (
 <Link
 href={buildHref(page + 1)}
 className="grid h-8 w-8 place-items-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
 aria-label="Next page"
 >
 <ChevronRight size={15} />
 </Link>
 ) : (
 <span className="grid h-8 w-8 place-items-center rounded-lg text-[var(--text-muted)]">
 <ChevronRight size={15} />
 </span>
 )}
 </div>
 </nav>
 );
}
