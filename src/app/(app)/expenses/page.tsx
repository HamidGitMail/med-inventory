import Link from"next/link";
import { Pencil, Plus, Search, Trash2 } from"lucide-react";

import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { ConfirmSubmit } from"@/components/ui/confirm-submit";
import { Flash } from"@/components/ui/flash";
import { Input } from"@/components/ui/form-controls";
import { ScrollableTable } from"@/components/ui/scrollable-table";
import { SplitWorkspace } from"@/components/ui/split-workspace";
import { buttonClasses } from"@/components/ui/button";
import { requireSession } from"@/lib/auth";
import { getExpenseCode, getExpenseLog, listExpenseCodes, listExpenseLogs } from"@/lib/procedures";
import { formatDate, formatMoney } from"@/lib/utils";

import { deleteExpenseCode, deleteExpenseLog } from"./actions";
import { ExpenseCodeForm } from"./expense-code-form";
import { ExpenseLogForm } from"./expense-log-form";

export const instant = false;

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; edit?: string; flash?: string; error?: string }> }) {
 const session = await requireSession();
 const { tab ="logs", q ="", edit, flash, error } = await searchParams;
 const activeTab = tab ==="codes" ?"codes" :"logs";

 const [codes, logs, editingCode, editingLog] = await Promise.all([
 listExpenseCodes(session.shopId, activeTab ==="codes" ? q :""),
 listExpenseLogs(session.shopId, activeTab ==="logs" ? q :""),
 edit && activeTab ==="codes" ? getExpenseCode(session.shopId, edit) : Promise.resolve(null),
 edit && activeTab ==="logs" ? getExpenseLog(session.shopId, edit) : Promise.resolve(null),
 ]);

 const total = logs.reduce((sum, row) => sum + Number(row.amount), 0);
 const editingLogMeta = splitLogMethod(editingLog?.description ?? null);

 return (
 <div className="">
 <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
 <div>
 <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Expenses</h1>
 <p className="mt-1 text-sm text-[var(--text-muted)]">Expense codes and daily logs · log total {formatMoney(total)}</p>
 </div>
 <div className="flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5" data-guide="expenses-tabs">
 {["logs","codes"].map((item) => (
 <Link key={item} href={`/expenses?tab=${item}`} className={activeTab === item ?"rounded-md bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] shadow-card" :"rounded-md px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"}>{item ==="logs" ?"Expense logs" :"Expense codes"}</Link>
 ))}
 </div>
 </div>
 <Flash message={flash} />
 {error ? <p role="alert" className="mb-5 rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p> : null}

 <SplitWorkspace
 toolbar={
 <form method="get" className="relative w-full sm:w-56" data-guide="expenses-search">
 <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
 <input type="hidden" name="tab" value={activeTab} />
 <Input name="q" defaultValue={q} placeholder="Search…" className="pl-9" />
 </form>
 }
 actions={<Link href={`/expenses?tab=${activeTab}&new=1`} className={buttonClasses("primary")}><Plus size={16} />{activeTab ==="codes" ?"New expense" :"Log expense"}</Link>}
 >
 {activeTab ==="codes" ? (
 <ScrollableTable
 head={<tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]"><th className="px-5 py-3 font-semibold">Expense</th><th className="px-3 py-3 font-semibold">Rate</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr>}
 total={codes.length}
 className="overflow-hidden"
 data-guide="expenses-list"
 >
 {codes.map((code) => (<tr key={code.id}><td className="px-5 py-3"><Link href={`/expenses?tab=codes&edit=${code.id}`} className="font-medium text-[var(--text)] hover:text-[var(--color-teal)]">{code.expense}</Link><p className="text-xs text-[var(--text-muted)]">{code.description ??"—"}</p></td><td className="px-3 py-3 text-[var(--text)]">{formatMoney(code.rate)}</td><td className="px-5 py-3"><div className="flex justify-end gap-1"><Link href={`/expenses?tab=codes&edit=${code.id}`} className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-alt)]"><Pencil size={15} /></Link><form action={deleteExpenseCode.bind(null, code.id)}><ConfirmSubmit message="Delete this expense code?" className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></ConfirmSubmit></form></div></td></tr>))}
 </ScrollableTable>
 ) : (
 <ScrollableTable
 head={<tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]"><th className="px-5 py-3 font-semibold">Date</th><th className="px-3 py-3 font-semibold">Expense</th><th className="px-3 py-3 text-right font-semibold">Amount</th><th className="px-3 py-3 font-semibold hidden lg:table-cell">By</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr>}
 total={logs.length}
 className="overflow-hidden"
 data-guide="expenses-list"
 >
 {logs.map((log) => (<tr key={log.id}><td className="px-5 py-3 text-[var(--text)]">{formatDate(log.entry_date)}</td><td className="px-3 py-3"><Link href={`/expenses?tab=logs&edit=${log.id}`} className="font-medium text-[var(--text)] hover:text-[var(--color-teal)]">{log.expense}</Link><p className="text-xs text-[var(--text-muted)]">{log.description ??"—"}</p></td><td className="px-3 py-3 text-right font-medium text-[var(--text)]">{formatMoney(log.amount)}</td><td className="px-3 py-3 text-xs text-[var(--text-muted)] hidden lg:table-cell">{log.created_by ?? "—"}</td><td className="px-5 py-3"><div className="flex justify-end gap-1"><Link href={`/expenses?tab=logs&edit=${log.id}`} className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-alt)]"><Pencil size={15} /></Link><form action={deleteExpenseLog.bind(null, log.id)}><ConfirmSubmit message="Delete this expense log?" className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></ConfirmSubmit></form></div></td></tr>))}
 </ScrollableTable>
 )}

 <Card className="h-fit"><CardHeader><CardTitle>{activeTab ==="codes" ? (editingCode ?"Edit expense" :"New expense") : (editingLog ?"Edit log" :"New log")}</CardTitle></CardHeader><CardBody>{activeTab ==="codes" ? <ExpenseCodeForm key={editingCode?.id ??"new-code"} item={editingCode ? { id: editingCode.id, expense: editingCode.expense, description: editingCode.description, rate: String(editingCode.rate) } : null} /> : <ExpenseLogForm key={editingLog?.id ??"new-log"} item={editingLog ? { id: editingLog.id, expense_code: (editingLog as any).expense_code ?? codes.find(c => c.expense === editingLog.expense)?.id ?? "", date: new Date(editingLog.entry_date), method: editingLogMeta.method, rate: editingLog.rate, qty: editingLog.qty, markup: editingLog.markup, discount: editingLog.discount, description: editingLogMeta.description } : null} codes={codes.map(c=>({ id: c.id, expense: c.expense, rate: String(c.rate) }))} />}</CardBody></Card>
 </SplitWorkspace>
 </div>
 );
}

function splitLogMethod(description: string | null) {
 const match = /^\[(CASH|CHEQUE|TRANSFER|OTHER)\]\s*/.exec(description ?? "");
 return {
 method: match?.[1] ?? "CASH",
 description: (description ?? "").replace(/^\[(CASH|CHEQUE|TRANSFER|OTHER)\]\s*/, ""),
 };
}
