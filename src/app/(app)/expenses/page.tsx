import Link from "next/link";
import { Pencil, Search, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Flash } from "@/components/ui/flash";
import { Input } from "@/components/ui/form-controls";
import { SplitWorkspace } from "@/components/ui/split-workspace";
import { requireSession } from "@/lib/auth";
import { getExpenseCode, getExpenseLog, listExpenseCodes, listExpenseLogs } from "@/lib/procedures";
import { formatDate, formatMoney } from "@/lib/utils";

import { deleteExpenseCode, deleteExpenseLog } from "./actions";
import { ExpenseCodeForm } from "./expense-code-form";
import { ExpenseLogForm } from "./expense-log-form";

export const instant = false;

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; edit?: string; flash?: string; error?: string }> }) {
  const session = await requireSession();
  const { tab = "logs", q = "", edit, flash, error } = await searchParams;
  const activeTab = tab === "codes" ? "codes" : "logs";

  const [codes, logs, editingCode, editingLog] = await Promise.all([
    listExpenseCodes(session.shopId, activeTab === "codes" ? q : ""),
    listExpenseLogs(session.shopId, activeTab === "logs" ? q : ""),
    edit && activeTab === "codes" ? getExpenseCode(session.shopId, edit) : Promise.resolve(null),
    edit && activeTab === "logs" ? getExpenseLog(session.shopId, edit) : Promise.resolve(null),
  ]);

  const total = logs.reduce((sum, row) => sum + Number(row.amount), 0);

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Expenses</h1>
          <p className="mt-1 text-sm text-slate-500">Expense codes and daily logs · log total {formatMoney(total)}</p>
        </div>
        <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          {["logs", "codes"].map((item) => (
            <Link key={item} href={`/expenses?tab=${item}`} className={activeTab === item ? "rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-sm" : "rounded-md px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"}>{item === "logs" ? "Expense logs" : "Expense codes"}</Link>
          ))}
        </div>
      </div>
      <Flash message={flash} />
      {error ? <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p> : null}

      <SplitWorkspace gridClassName="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>{activeTab === "logs" ? "Expense logs" : "Expense codes"}</CardTitle>
            <form method="get" className="relative w-full sm:w-56">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="hidden" name="tab" value={activeTab} />
              <Input name="q" defaultValue={q} placeholder="Search…" className="pl-9" />
            </form>
          </CardHeader>
          <div className="overflow-x-auto">
            {activeTab === "codes" ? (
              <table className="w-full text-sm"><thead><tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3 font-semibold">Expense</th><th className="px-3 py-3 font-semibold">Rate</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{codes.map((code) => (<tr key={code.id}><td className="px-5 py-3"><Link href={`/expenses?tab=codes&edit=${code.id}`} className="font-medium text-slate-900 hover:text-emerald-700">{code.expense}</Link><p className="text-xs text-slate-500">{code.description ?? "—"}</p></td><td className="px-3 py-3 text-slate-600">{formatMoney(code.rate)}</td><td className="px-5 py-3"><div className="flex justify-end gap-1"><Link href={`/expenses?tab=codes&edit=${code.id}`} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"><Pencil size={15} /></Link><form action={deleteExpenseCode.bind(null, code.id)}><ConfirmSubmit message="Delete this expense code?" className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></ConfirmSubmit></form></div></td></tr>))}</tbody></table>
            ) : (
              <table className="w-full text-sm"><thead><tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3 font-semibold">Date</th><th className="px-3 py-3 font-semibold">Expense</th><th className="px-3 py-3 text-right font-semibold">Amount</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{logs.map((log) => (<tr key={log.id}><td className="px-5 py-3 text-slate-600">{formatDate(log.entry_date)}</td><td className="px-3 py-3"><Link href={`/expenses?tab=logs&edit=${log.id}`} className="font-medium text-slate-900 hover:text-emerald-700">{log.expense}</Link><p className="text-xs text-slate-500">{log.description ?? "—"}</p></td><td className="px-3 py-3 text-right font-medium text-slate-800">{formatMoney(log.amount)}</td><td className="px-5 py-3"><div className="flex justify-end gap-1"><Link href={`/expenses?tab=logs&edit=${log.id}`} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"><Pencil size={15} /></Link><form action={deleteExpenseLog.bind(null, log.id)}><ConfirmSubmit message="Delete this expense log?" className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></ConfirmSubmit></form></div></td></tr>))}</tbody></table>
            )}
          </div>
        </Card>

        <Card className="h-fit"><CardHeader><CardTitle>{activeTab === "codes" ? (editingCode ? "Edit expense" : "New expense") : (editingLog ? "Edit log" : "New log")}</CardTitle></CardHeader><CardBody>{activeTab === "codes" ? <ExpenseCodeForm key={editingCode?.id ?? "new-code"} item={editingCode} /> : <ExpenseLogForm key={editingLog?.id ?? "new-log"} item={editingLog ? { ...editingLog, entry_date: new Date(editingLog.entry_date).toISOString().slice(0,10) } : null} codes={codes.map(c=>({expense:c.expense}))} />}</CardBody></Card>
      </SplitWorkspace>
    </div>
  );
}
