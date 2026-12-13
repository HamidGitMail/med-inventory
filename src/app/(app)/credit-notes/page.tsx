import Link from "next/link";
import { Pencil, Plus, Search, Trash2, FileText } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { DateRangeFilter, validDateParam } from "@/components/ui/date-range";
import { Flash } from "@/components/ui/flash";
import { Input } from "@/components/ui/form-controls";
import { SplitWorkspace } from "@/components/ui/split-workspace";
import { accountDisplayName } from "@/lib/accounts";
import { requireSession } from "@/lib/auth";
import { getCustomerCreditNote, getCustomerCreditNoteDetails, getQuickCustomerNote, listAccountItemHistory, listAccountItemRestrictions, listAccounts, listCustomerCreditNotes, listItems, nextCustomerCreditNoteNumber } from "@/lib/procedures";
import { formatDate, formatMoney } from "@/lib/utils";
import { deleteCustomerCreditNoteAction } from "./actions";
import { CustomerCreditNoteForm, type LineDraft } from "./credit-note-form";

export const instant = false;
const filters = [{ key: "all", label: "All" }, { key: "unpaid", label: "Unpaid" }, { key: "paid", label: "Paid" }];
function dateInput(value: Date | string | null | undefined) { if (!value) return ""; const d = typeof value === "string" ? new Date(value) : value; if (Number.isNaN(d.getTime())) return ""; return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }
const decimal = (v: unknown) => v === null || v === undefined ? "" : String(Number(v));

export default async function CustomerCreditNotesPage({ searchParams }: { searchParams: Promise<{ q?: string; filter?: string; from?: string; to?: string; edit?: string; flash?: string; error?: string }> }) {
  const session = await requireSession();
  const { q = "", filter = "all", from: fromParam, to: toParam, edit, flash, error } = await searchParams;
  const activeFilter = filters.some((f) => f.key === filter) ? filter : "all";
  const from = validDateParam(fromParam); const to = validDateParam(toParam);
  const [notes, accountRows, items, editing, editingLines, restrictionRows, historyRows, nextNumber] = await Promise.all([
    listCustomerCreditNotes(session.shopId, activeFilter, q, from, to),
    listAccounts(session.shopId, "customer", ""),
    listItems(session.shopId, ""),
    edit ? getCustomerCreditNote(session.shopId, edit) : Promise.resolve(null),
    edit ? getCustomerCreditNoteDetails(session.shopId, edit) : Promise.resolve([]),
    listAccountItemRestrictions(session.shopId),
    listAccountItemHistory(session.shopId),
    nextCustomerCreditNoteNumber(session.shopId),
  ]);
  const restrictions: Record<string, string[]> = {}; for (const row of restrictionRows) (restrictions[row.account_id] ??= []).push(row.item_name);
  const history: Record<string, string[]> = {}; for (const row of historyRows) (history[row.account_id] ??= []).push(row.item_name);
  const quickContact = editing ? await getQuickCustomerNote(session.shopId, editing.credit_note_number) : null;
  const accounts = accountRows.map((row) => ({ id: row.id, code: row.code, name: accountDisplayName({ salutation: row.salutation, firstName: row.first_name, middleName: row.middle_name, lastName: row.last_name, parent: row.parent }) }));
  const lines: LineDraft[] = editingLines.map((l) => ({ itemName: l.item_name ?? "", pack: l.pack ?? "", qty: decimal(l.qty), totalUnits: l.total_units === null ? "" : String(l.total_units), batch: l.batch ?? "", mrp: decimal(l.mrp), expDate: dateInput(l.exp_date), rate: decimal(l.mrp), discount: decimal(l.discount), vat: decimal(l.vat) }));
  const editingDefaults = editing ? { id: editing.id, accountId: quickContact ? "" : editing.account_id, noteDate: dateInput(editing.note_date), memo: editing.memo, client: quickContact?.name ?? editing.client, quick: Boolean(quickContact), clientPhone: quickContact?.phone ?? "", clientAddress: quickContact?.address ?? "" } : null;
  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold tracking-tight text-slate-900">Customer credit notes</h1><p className="mt-1 text-sm text-slate-500">Returns/adjustments that reduce what a customer owes.</p></div>
      </div>
      <Flash message={flash} />
      {error ? <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p> : null}
      <SplitWorkspace gridClassName="grid gap-6 xl:grid-cols-[minmax(0,1fr)_460px]" toolbar={<>
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">{filters.map((f) => <Link key={f.key} href={f.key === "all" ? "/credit-notes" : `/credit-notes?filter=${f.key}`} className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${activeFilter === f.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>{f.label}</Link>)}</div>
        <form method="get" className="relative w-full sm:w-64">{activeFilter !== "all" ? <input type="hidden" name="filter" value={activeFilter} /> : null}{from ? <input type="hidden" name="from" value={from} /> : null}{to ? <input type="hidden" name="to" value={to} /> : null}<Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input name="q" defaultValue={q} placeholder="Search note / customer..." className="pl-9" /></form>
        <DateRangeFilter action="/credit-notes" from={from} to={to} hidden={{ q, filter: activeFilter }} active={Boolean(from || to)} />
      </>} actions={<Link href="/credit-notes" className={buttonClasses("primary")}><Plus size={16} />New credit note</Link>}>
        <Card className="overflow-hidden">
          {notes.length === 0 ? <CardBody><div className="rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center"><span className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-400"><FileText size={18} /></span><p className="text-sm font-medium text-slate-700">No credit notes yet.</p></div></CardBody> : (
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500"><th className="px-5 py-3 font-semibold">Note</th><th className="px-3 py-3 font-semibold">Customer</th><th className="px-3 py-3 font-semibold">Date</th><th className="px-3 py-3 text-right font-semibold">Amount</th><th className="px-3 py-3 font-semibold">Status</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{notes.map((n) => (
              <tr key={n.id} className="hover:bg-slate-50/70"><td className="px-5 py-3 font-medium text-slate-900">CN-{n.credit_note_number}</td><td className="px-3 py-3 text-slate-700">{n.account_name}</td><td className="px-3 py-3 text-slate-600">{formatDate(n.note_date)}</td><td className="px-3 py-3 text-right font-medium">{formatMoney(Number(n.note_amount))}</td><td className="px-3 py-3"><Badge tone={n.paid ? "emerald" : "amber"}>{n.paid ? "Settled" : "Open"}</Badge></td><td className="px-5 py-3"><div className="flex items-center justify-end gap-1"><a href={`/api/print/credit-note?id=${n.id}`} target="_blank" className="rounded-md px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100">Print</a><Link href={`/credit-notes?edit=${n.id}`} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label="Edit"><Pencil size={15} /></Link><form action={deleteCustomerCreditNoteAction.bind(null, n.id)}><ConfirmSubmit message="Delete this credit note? Customer balance will be recalculated." className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></ConfirmSubmit></form></div></td></tr>
            ))}</tbody></table></div>
          )}
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-3"><div><CardTitle>{editing ? `Edit CN-${editing.credit_note_number}` : "New credit note"}</CardTitle><p className="mt-0.5 text-xs text-slate-500">Credit note reduces the customer&apos;s balance.</p></div>{editing ? <Link href="/credit-notes" className="text-sm font-medium text-slate-500 hover:text-slate-800">Cancel</Link> : null}</CardHeader>
          <CardBody><CustomerCreditNoteForm note={editingDefaults} lines={lines} accounts={accounts} items={items.map(i=>({name:i.name, pack:i.pack}))} restrictions={restrictions} history={history} nextNumber={nextNumber} /></CardBody>
        </Card>
      </SplitWorkspace>
    </div>
  );
}
