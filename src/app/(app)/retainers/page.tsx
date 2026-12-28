import Link from"next/link";
import { Plus, Search, Trash2, Wallet } from"lucide-react";

import { Badge } from"@/components/ui/badge";
import { buttonClasses } from"@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { ConfirmSubmit } from"@/components/ui/confirm-submit";
import { DateRangeFilter, validDateParam } from"@/components/ui/date-range";
import { Flash } from"@/components/ui/flash";
import { Input } from"@/components/ui/form-controls";
import { ScrollableTable } from"@/components/ui/scrollable-table";
import { SplitWorkspace } from"@/components/ui/split-workspace";
import { requireSession } from"@/lib/auth";
import { accountDisplayName } from"@/lib/accounts";
import { listAccounts, listRetainers, openPaymentDocuments } from"@/lib/procedures";
import { dateInput, formatDate, formatDateTime, formatMoney } from"@/lib/utils";

import { deleteRetainer } from"./actions";
import { RetainerForm } from"./retainer-form";

export const instant = false;

const KIND: Record<string, { label: string; tone:"emerald" |"amber" |"rose" |"slate" }> = {
 RECEIVE: { label:"Received (credit)", tone:"emerald" },
 OPENING: { label:"Opening (retainer)", tone:"emerald" },
 APPLY: { label:"Applied (debit)", tone:"amber" },
 REFUND: { label:"Refunded (debit)", tone:"rose" },
};
function kindFor(row: { kind: string; source?: string | null }) {
 if (row.source === "CREDIT_NOTE") return { label:"Credit Note", tone:"emerald" as const };
 return KIND[row.kind] ?? { label: row.kind, tone:"slate" as const };
}

export default async function RetainersPage({
 searchParams,
}: {
 searchParams: Promise<{ q?: string; new?: string; flash?: string; error?: string; from?: string; to?: string }>;
}) {
 const session = await requireSession();
 const sp = await searchParams;
 const q = sp.q ??"";
 const from = validDateParam(sp.from);
 const to = validDateParam(sp.to);

 const [rows, accounts] = await Promise.all([
 listRetainers(session.shopId, q, from, to),
 listAccounts(session.shopId,"customer"),
 ]);

 const accountOptions = accounts.map((a) => ({
 id: a.id,
 code: a.code,
 name: accountDisplayName({
 salutation: a.salutation, firstName: a.first_name, middleName: a.middle_name,
 lastName: a.last_name, parent: a.parent,
 }),
 }));

 const initialDocs = accountOptions[0]
 ? (await openPaymentDocuments(session.shopId,"customer", accountOptions[0].id)).map((r) => ({
 ...r, doc_date: dateInput(r.doc_date), doc_amount: Number(r.doc_amount), balance: Number(r.balance),
 }))
 : [];

 const credited = rows.reduce((s, r) => s + (Number(r.balance_effect) > 0 ? Number(r.balance_effect) : 0), 0);
 const debited = rows.reduce((s, r) => s + (Number(r.balance_effect) < 0 ? Math.abs(Number(r.balance_effect)) : 0), 0);
 const net = credited - debited;

 return (
 <div className="">
 <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
 <div>
 <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Customer retainers</h1>
 <p className="mt-1 text-sm text-[var(--text-muted)]">
 {rows.length} transaction{rows.length === 1 ?"" :"s"} · credited {formatMoney(credited)} · debited {formatMoney(debited)} · net effect {formatMoney(net)}
 </p>
 </div>
 </div>

 <Flash message={sp.flash} />
 {sp.error ? <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{sp.error}</p> : null}

 <SplitWorkspace
 toolbar={
 <>
 <form className="relative w-full sm:w-64" data-guide="retainers-search-date">
 <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
 {from ? <input type="hidden" name="from" value={from} /> : null}
 {to ? <input type="hidden" name="to" value={to} /> : null}
 <Input name="q" defaultValue={q} placeholder="Search customer / ref..." className="pl-8" />
 </form>
 <DateRangeFilter action="/retainers" from={from} to={to} hidden={{ q }} active={Boolean(from || to)} />
 </>
 }
 actions={
 <Link href="/retainers?new=1" className={buttonClasses("primary")}>
 <Plus size={16} /> New retainer transaction
 </Link>
 }
 >
 <ScrollableTable
 total={rows.length}
 empty={<p className="py-8 text-center text-sm text-[var(--text-muted)]">No retainer transactions yet. Receive, apply, or refund a customer retainer from the editor.</p>}
 className="overflow-hidden"
 data-guide="retainers-list"
 head={
 <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]">
 <th className="px-5 py-3 font-semibold">Date</th>
 <th className="px-3 py-3 font-semibold">Customer</th>
 <th className="px-3 py-3 font-semibold hidden md:table-cell">Type</th>
 <th className="px-3 py-3 text-right font-semibold">Amount</th>
 <th className="px-3 py-3 text-right font-semibold hidden md:table-cell">Applied</th>
 <th className="px-3 py-3 text-right font-semibold hidden md:table-cell">Balance effect</th>
 <th className="px-3 py-3 font-semibold hidden md:table-cell">Ref / memo</th>
 <th className="px-5 py-3 text-right font-semibold">Actions</th>
 </tr>
 }
 >
 {rows.map((row) => {
 const meta = kindFor(row);
 const effect = Number(row.balance_effect);
 return (
 <tr key={row.id} className="hover:bg-[var(--surface)]">
 <td className="whitespace-nowrap px-5 py-3 text-[var(--text)]">{formatDateTime(row.entry_date)}</td>
 <td className="px-3 py-3">
 <p className="font-medium text-[var(--text)]">{row.account_name}</p>
 <p className="text-xs text-[var(--text-muted)]">{row.account_code}</p>
 </td>
 <td className="px-3 py-3 hidden md:table-cell"><Badge tone={meta.tone}>{meta.label}</Badge></td>
 <td className="px-3 py-3 text-right font-medium text-[var(--text)]">{formatMoney(Number(row.amount))}</td>
 <td className="px-3 py-3 text-right text-[var(--text)] hidden md:table-cell">{Number(row.applied) > 0 ? formatMoney(Number(row.applied)) :"—"}</td>
 <td className={"px-3 py-3 text-right font-semibold hidden md:table-cell " + (effect >= 0 ?"text-[var(--color-teal)]" :"text-rose-700")}>
 {effect >= 0 ?"+" :"-"}{formatMoney(Math.abs(effect))}
 <div className="text-[11px] font-normal text-[var(--text-muted)]">{effect >= 0 ?"credited to retainer" :"debited from retainer"}</div>
 </td>
 <td className="max-w-[220px] truncate px-3 py-3 text-[var(--text-muted)] hidden md:table-cell" title={[row.reference, row.memo].filter(Boolean).join(" ·")}>
 {[row.reference, row.memo].filter(Boolean).join(" ·") ||"—"}
 </td>
 <td className="px-5 py-3 text-right">
 {row.kind ==="OPENING" ? (
 <Link href={`/accounts?edit=${row.account_id}`} className="text-xs font-medium text-[var(--color-teal)] hover:text-[var(--color-teal)]">Edit account</Link>
 ) : (
 <div className="flex items-center justify-end gap-1">
 <a href={`/api/print/receipt?id=${row.id}&kind=customer`} target="_blank" className="rounded-md px-2 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--row-hover)] hover:text-[var(--text)]" title="Print">Print</a>
 <form action={deleteRetainer.bind(null, row.id)}>
 <ConfirmSubmit
 message="Delete this retainer transaction? The retainer balance and any applied invoices will be reversed."
 className="inline-flex rounded-md p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600"
 >
 <Trash2 size={15} />
 </ConfirmSubmit>
 </form>
 </div>
 )}
 </td>
 </tr>
 );
 })}
 </ScrollableTable>

 <Card>
 <CardHeader className="flex-row items-center justify-between gap-3">
 <div className="flex items-center gap-2">
 <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-teal)]/10 text-[var(--color-teal)]"><Wallet size={18} /></div>
 <div>
 <CardTitle>New retainer transaction</CardTitle>
 <p className="mt-0.5 text-xs text-[var(--text-muted)]">Receive retainer (credits balance), apply it to invoices, or refund it (debits balance).</p>
 </div>
 </div>
 <Link href="/retainers" className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)]">Close</Link>
 </CardHeader>
 <CardBody>
 {accountOptions.length === 0 ? <p className="text-sm text-[var(--text-muted)]">Add a customer account first.</p> : <RetainerForm accounts={accountOptions.slice(0, 50)} initialDocs={initialDocs} />}
 </CardBody>
 </Card>
 </SplitWorkspace>
 </div>
 );
}
