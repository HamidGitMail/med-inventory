import { revalidatePath } from"next/cache";
import { redirect } from"next/navigation";

import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { requireSession } from"@/lib/auth";
import { getDayClosureSummary, saveDayClosure } from"@/lib/procedures";
import { formatMoney } from"@/lib/utils";
import { field } from"@/lib/validation";

function isoToday() {
 const d = new Date();
 return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

export const instant = false;

export default async function DayClosePage({
 searchParams,
}: {
 searchParams: Promise<{ date?: string; flash?: string }>;
}) {
 const session = await requireSession();
 const { date, flash } = await searchParams;
 const activeDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : isoToday();
 const summary = await getDayClosureSummary(session.shopId, activeDate);

 async function save(formData: FormData) {
   "use server";
   const s = await requireSession();
   const d = field(formData,"date") || isoToday();
   const counted = Number(field(formData,"countedCash") ||"0");
   const note = field(formData,"note") ??"";
   const system = Number(field(formData,"systemCash") ||"0");
   await saveDayClosure(s.shopId, s.userId, d, system, counted, note);
   revalidatePath("/day-close");
   redirect(`/day-close?date=${d}&flash=Day%20closed`);
 }

 return (
   <div className="space-y-6">
     <div className="flex flex-wrap items-end justify-between gap-3">
       <div>
         <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Day close</h1>
         <p className="mt-1 text-sm text-[var(--text-muted)]">End-of-day cash reconciliation.</p>
       </div>
       <form method="get" action="/day-close" className="flex items-end gap-2 text-xs" data-guide="dayclose-date">
         <label className="flex flex-col gap-1 text-[var(--text)]">
           Date
           <input type="date" name="date" defaultValue={activeDate} className="rounded-md border border-[var(--border)] px-2 py-1.5 text-sm" />
         </label>
         <button type="submit" className="rounded-md bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--row-hover)]">View</button>
       </form>
     </div>

     {flash ? <p className="rounded-[var(--radius-sm)] border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">{flash}</p> : null}

     <Card data-guide="dayclose-summary">
       <CardHeader><CardTitle>Cash summary for {activeDate}</CardTitle></CardHeader>
       <CardBody className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
         <Stat label="Cash received" value={formatMoney(summary?.cash_received)} />
         <Stat label="Cash paid" value={formatMoney(summary?.cash_paid)} />
         <Stat label="Expenses" value={formatMoney(summary?.expenses)} />
         <Stat label="Net cash (system)" value={formatMoney(summary?.net_cash)} />
       </CardBody>
     </Card>

     <Card>
       <CardHeader>
         <CardTitle>{summary?.is_closed ? "Day already closed" : "Close today"}</CardTitle>
       </CardHeader>
       <CardBody>
         <form action={save} className="grid gap-4 sm:grid-cols-2" data-guide="dayclose-form">
           <input type="hidden" name="date" value={activeDate} />
           <input type="hidden" name="systemCash" value={String(Number(summary?.net_cash ?? 0))} />
           <div>
             <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Counted cash in drawer</label>
             <input name="countedCash" type="number" step="0.01" defaultValue={summary?.is_closed ? String(Number(summary.counted_cash ?? 0)) : ""} className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm" required />
           </div>
           <div>
             <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Note (optional)</label>
             <input name="note" type="text" defaultValue={summary?.closure_note ??""} maxLength={500} className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm" />
           </div>
           {summary?.is_closed ? (
             <div className="sm:col-span-2">
               <p className="rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                 Already closed. Variance: {formatMoney(summary.variance)}.
                 Re-submit to update.
               </p>
             </div>
           ) : null}
           <div className="sm:col-span-2">
             <button type="submit" className="rounded-md bg-[var(--color-teal)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
               {summary?.is_closed ? "Update closing" : "Close day"}
             </button>
           </div>
         </form>
       </CardBody>
     </Card>
   </div>
 );
}

function Stat({ label, value }: { label: string; value: string | number }) {
 return (
   <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
     <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">{label}</p>
     <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--text)]">{value}</p>
   </div>
 );
}
