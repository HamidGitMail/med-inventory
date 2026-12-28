import Link from"next/link";
import { Pencil, Plus, Search, Trash2, FileText } from"lucide-react";
import { Badge } from"@/components/ui/badge";
import { buttonClasses } from"@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { ConfirmSubmit } from"@/components/ui/confirm-submit";
import { DateRangeFilter, validDateParam } from"@/components/ui/date-range";
import { Flash } from"@/components/ui/flash";
import { Input } from"@/components/ui/form-controls";
import { ScrollableTable } from"@/components/ui/scrollable-table";
import { SplitWorkspace } from"@/components/ui/split-workspace";
import { accountDisplayName } from"@/lib/accounts";
import { requireSession } from"@/lib/auth";
import { getDistributorCreditNote, getDistributorCreditNoteDetails, listAccountItemRestrictions, listAccounts, listDistributorCreditNotes, listItems } from"@/lib/procedures";
import { dateInput, formatDate, formatMoney } from"@/lib/utils";
import { deleteDistributorCreditNoteAction } from"./actions";
import { DistributorCreditNoteForm, type LineDraft } from"./credit-note-form";

export const instant = false;
const filters = [{ key:"all", label:"All" }, { key:"unpaid", label:"Unpaid" }, { key:"paid", label:"Paid" }];

const decimal = (v: unknown) => v === null || v === undefined ?"" : String(Number(v));

export default async function DistributorCreditNotesPage({ searchParams }: { searchParams: Promise<{ q?: string; filter?: string; from?: string; to?: string; edit?: string; flash?: string; error?: string }> }) {
 const session = await requireSession();
 const { q ="", filter ="all", from: fromParam, to: toParam, edit, flash, error } = await searchParams;
 const activeFilter = filters.some((f) => f.key === filter) ? filter :"all";
 const from = validDateParam(fromParam); const to = validDateParam(toParam);
 const [notes, accountRows, items, editing, editingLines, restrictionRows] = await Promise.all([
 listDistributorCreditNotes(session.shopId, activeFilter, q, from, to),
 listAccounts(session.shopId,"distributor",""),
 listItems(session.shopId,""),
 edit ? getDistributorCreditNote(session.shopId, edit) : Promise.resolve(null),
 edit ? getDistributorCreditNoteDetails(session.shopId, edit) : Promise.resolve([]),
 listAccountItemRestrictions(session.shopId),
 ]);
 const restrictions: Record<string, string[]> = {}; for (const row of restrictionRows) (restrictions[row.account_id] ??= []).push(row.item_name);
 const accounts = accountRows.map((row) => ({ id: row.id, code: row.code, name: accountDisplayName({ salutation: row.salutation, firstName: row.first_name, middleName: row.middle_name, lastName: row.last_name, parent: row.parent }) }));
 const lines: LineDraft[] = editingLines.map((l) => ({ itemName: l.item_name ??"", pack: l.pack ??"", qty: decimal(l.qty), totalUnits: l.total_units === null ?"" : String(l.total_units), batch: l.batch ??"", mrp: decimal(l.mrp), expDate: dateInput(l.exp_date), rate: decimal(l.rate), discount: decimal(l.discount), vat: decimal(l.vat), free: l.free === null || l.free === undefined ?"0" : String(l.free) }));
 const editingDefaults = editing ? { id: editing.id, accountId: editing.account_id, noteNumber: editing.credit_note_number, noteDate: dateInput(editing.note_date), memo: editing.memo } : null;
 return (
 <div className="">
 <div className="mb-6"><h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Distributor credit notes</h1><p className="mt-1 text-sm text-[var(--text-muted)]">Returns/adjustments that reduce what you owe a distributor.</p></div>
 <Flash message={flash} />
 {error ? <p role="alert" className="mb-5 rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p> : null}
 <SplitWorkspace toolbar={<>
 <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[var(--surface-alt)] p-1" data-guide="dcn-filters-search">{filters.map((f) => <Link key={f.key} href={f.key ==="all" ?"/distributor-credit-notes" : `/distributor-credit-notes?filter=${f.key}`} className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${activeFilter === f.key ?"bg-[var(--surface)] text-[var(--text)] shadow-card" :"text-[var(--text)] hover:text-[var(--text)]"}`}>{f.label}</Link>)}</div>
 <form method="get" className="relative w-full sm:w-64">{activeFilter !=="all" ? <input type="hidden" name="filter" value={activeFilter} /> : null}{from ? <input type="hidden" name="from" value={from} /> : null}{to ? <input type="hidden" name="to" value={to} /> : null}<Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" /><Input name="q" defaultValue={q} placeholder="Search note / distributor..." className="pl-9" /></form>
 <DateRangeFilter action="/distributor-credit-notes" from={from} to={to} hidden={{ q, filter: activeFilter }} active={Boolean(from || to)} />
 </>} actions={<Link href="/distributor-credit-notes" className={buttonClasses("primary")} data-guide="dcn-new"><Plus size={16} />New credit note</Link>}>
 <ScrollableTable
 head={<tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]"><th className="px-5 py-3 font-semibold">Note</th><th className="px-3 py-3 font-semibold">Distributor</th><th className="px-3 py-3 font-semibold hidden md:table-cell">Date</th><th className="px-3 py-3 text-right font-semibold hidden md:table-cell">Qty</th><th className="px-3 py-3 text-right font-semibold hidden md:table-cell">Units</th><th className="px-3 py-3 font-semibold hidden md:table-cell">Batch</th><th className="px-3 py-3 text-right font-semibold">Amount</th><th className="px-3 py-3 font-semibold hidden md:table-cell">Status</th><th className="px-3 py-3 font-semibold hidden lg:table-cell">By</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr>}
 total={notes.length}
 empty={<div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] px-6 py-12 text-center"><span className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-full bg-[var(--surface-alt)] text-[var(--text-muted)]"><FileText size={18} /></span><p className="text-sm font-medium text-[var(--text)]">No distributor credit notes yet.</p></div>}
 className="overflow-hidden"
 data-guide="dcn-list"
 >
 {notes.map((n) => (
 <tr key={n.id} className="hover:bg-[var(--surface)]"><td className="px-5 py-3 font-medium text-[var(--text)]">DCN-{n.credit_note_number}</td><td className="px-3 py-3 text-[var(--text)]">{n.account_name}</td><td className="px-3 py-3 text-[var(--text)] hidden md:table-cell">{formatDate(n.note_date)}</td><td className="px-3 py-3 text-right hidden md:table-cell">{Number(n.total_qty)}</td><td className="px-3 py-3 text-right hidden md:table-cell">{n.total_units ?? "—"}</td><td className="px-3 py-3 text-[var(--text-muted)] text-xs max-w-[120px] truncate hidden md:table-cell" title={n.batches ?? ""}>{n.batches ?? "—"}</td><td className="px-3 py-3 text-right font-medium">{formatMoney(Number(n.note_amount))}</td><td className="px-3 py-3 hidden md:table-cell"><Badge tone={n.paid ?"emerald" :"amber"}>{n.paid ?"Settled" :"Open"}</Badge></td><td className="px-3 py-3 text-xs text-[var(--text-muted)] hidden lg:table-cell">{n.created_by ?? "—"}</td><td className="px-5 py-3"><div className="flex items-center justify-end gap-1"><a href={`/api/print/distributor-credit-note?id=${n.id}`} target="_blank" className="rounded-md px-2 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--surface-alt)]">Print</a><Link href={`/distributor-credit-notes?edit=${n.id}`} className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]" aria-label="Edit"><Pencil size={15} /></Link><form action={deleteDistributorCreditNoteAction.bind(null, n.id)}><ConfirmSubmit message="Delete this credit note? Distributor balance will be recalculated." className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></ConfirmSubmit></form></div></td></tr>
 ))}
 </ScrollableTable>
 <Card>
 <CardHeader className="flex-row items-center justify-between gap-3"><div><CardTitle>{editing ? `Edit DCN-${editing.credit_note_number}` :"New distributor credit note"}</CardTitle><p className="mt-0.5 text-xs text-[var(--text-muted)]">Credit note reduces the distributor balance.</p></div>{editing ? <Link href="/distributor-credit-notes" className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)]">Cancel</Link> : null}</CardHeader>
 <CardBody><DistributorCreditNoteForm note={editingDefaults} lines={lines} accounts={(() => { const top = accounts.slice(0, 50); const eId = editingDefaults?.accountId; if (eId && !top.some(a => a.id === eId)) { const f = accounts.find(a => a.id === eId); if (f) top.unshift(f); } return top; })()} items={items.slice(0, 50).map(i=>({name:i.name, pack:i.pack, source:i.source}))} restrictions={restrictions} /></CardBody>
 </Card>
 </SplitWorkspace>
 </div>
 );
}
