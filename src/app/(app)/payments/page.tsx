import Link from"next/link";
import { Banknote, Plus, Search, Trash2 } from"lucide-react";

import { Badge } from"@/components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { ConfirmSubmit } from"@/components/ui/confirm-submit";
import { DateRangeFilter, validDateParam } from"@/components/ui/date-range";
import { Flash } from"@/components/ui/flash";
import { Input } from"@/components/ui/form-controls";
import { ScrollableTable } from"@/components/ui/scrollable-table";
import { SplitWorkspace } from"@/components/ui/split-workspace";
import { buttonClasses } from"@/components/ui/button";
import { requireSession } from"@/lib/auth";
import {
 getAccount,
 getPaymentDetails,
 listAccounts,
 listPayments,
 openPaymentDocuments,
} from"@/lib/procedures";
import { dateInput, formatDate, formatDateTime, formatMoney } from"@/lib/utils";
import { paymentMethodLabel } from"@/lib/validation";
import { accountDisplayName } from"@/lib/accounts";

import { deletePayment } from"./actions";
import { PaymentForm } from"./payment-form";

export const instant = false;

export default async function PaymentsPage({
 searchParams,
}: {
 searchParams: Promise<{ kind?: string; q?: string; view?: string; from?: string; to?: string; account?: string; doc?: string; flash?: string; error?: string; source?: string }>;
}) {
 const session = await requireSession();
 const { kind ="customer", q ="", view, from: fromParam, to: toParam, account, doc, flash, error, source } = await searchParams;
 const activeKind = kind ==="distributor" ?"distributor" :"customer";
 const from = validDateParam(fromParam);
 const to = validDateParam(toParam);

 const [rows, accounts] = await Promise.all([
 listPayments(session.shopId, activeKind, q, from, to),
 listAccounts(session.shopId, activeKind),
 ]);

 const sourceFilter = source ?? "all";
 const paymentRows = sourceFilter === "all" ? rows
   : sourceFilter === "regular" ? rows.filter((r) => r.pay_method !== 2 && r.pay_method !== 3 && !r.reversal_of && (!r.credit_source || r.credit_source === "PAYMENT"))
   : sourceFilter === "overpayment" ? rows.filter((r) => r.credit_source === "OVERPAYMENT")
   : sourceFilter === "credit_note" ? rows.filter((r) => r.credit_source === "CREDIT_NOTE" || r.credit_source === "CREDIT_NOTE_REFUND")
   : sourceFilter === "retainer" ? rows.filter((r) => r.pay_method === 2 || r.pay_method === 3)
   : rows;

 // The list omits the walk-in accounts of quick invoices/bills, so a Pay link
 // for one of those has to fetch its account separately.
 const linked = account && !accounts.some((row) => row.id === account)
 ? await getAccount(session.shopId, account)
 : null;
 const selectable = linked && linked.is_customer === (activeKind === "customer")
 ? [...accounts, linked]
 : accounts;

 const accountOptions = selectable.map((account) => ({
 id: account.id,
 code: account.code,
 name: accountDisplayName({
 salutation: account.salutation,
 firstName: account.first_name,
 middleName: account.middle_name,
 lastName: account.last_name,
 parent: account.parent,
 }),
 creditBalance: activeKind === "customer" ? Number(account.retainer_available ?? 0) : Number(account.credit_available ?? 0),
 }));

 // A Pay link from a bill or invoice preselects the account and document.
 const initialAccountId = accountOptions.some((row) => row.id === account)
 ? (account ??"")
 : (accountOptions[0]?.id ??"");

 const [viewDetails, initialDocs] = await Promise.all([
 view ? getPaymentDetails(session.shopId, activeKind, view) : Promise.resolve([]),
 openPaymentDocuments(session.shopId, activeKind, initialAccountId)
 ]);

 const initialDocOptions = initialDocs.map((doc) => ({
 ...doc,
 doc_date: dateInput(doc.doc_date),
 doc_amount: Number(doc.doc_amount),
 balance: Number(doc.balance),
 }));

 const total = paymentRows.reduce((sum, row) => sum + Number(row.amount), 0);

 return (
 <div className="">
 <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
 <div>
 <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Payments</h1>
 <p className="mt-1 text-sm text-[var(--text-muted)]">
 {paymentRows.length} {activeKind} payment{paymentRows.length === 1 ?"" :"s"} · total {formatMoney(total)}
 </p>
 </div>
 <div className="flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5" data-guide="payments-kind-switch">
 {["customer","distributor"].map((item) => (
 <Link
 key={item}
 href={`/payments?kind=${item}${from ? `&from=${from}` :""}${to ? `&to=${to}` :""}`}
 className={
 activeKind === item
 ?"rounded-md bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] shadow-card"
 :"rounded-md px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
 }
 >
 {item ==="customer" ?"Customer receipts" :"Distributor payments"}
 </Link>
 ))}
 </div>
 </div>

 <Flash message={flash} />
 {error ? <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{error}</p> : null}

 <SplitWorkspace
 toolbar={
 <>
 <form className="relative w-full sm:w-72" data-guide="payments-search-date">
 <input type="hidden" name="kind" value={activeKind} />
 {from ? <input type="hidden" name="from" value={from} /> : null}
 {to ? <input type="hidden" name="to" value={to} /> : null}
 <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
 <Input name="q" defaultValue={q} placeholder="Search account or receipt..." className="pl-8" />
 </form>
 <DateRangeFilter action="/payments" from={from} to={to} hidden={{ kind: activeKind, q }} active={Boolean(from || to)} />
 <form method="get" className="flex items-center">
 <input type="hidden" name="kind" value={activeKind} />
 {q ? <input type="hidden" name="q" value={q} /> : null}
 {from ? <input type="hidden" name="from" value={from} /> : null}
 {to ? <input type="hidden" name="to" value={to} /> : null}
 <select name="source" defaultValue={sourceFilter} className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--text)]">
 <option value="all">All types</option>
 <option value="regular">Regular</option>
 <option value="overpayment">Overpayment</option>
 <option value="credit_note">Credit Note</option>
 <option value="retainer">{activeKind === "customer" ? "Retainer" : "Credit"} Apply/Refund</option>
 </select>
 <button type="submit" className="rounded bg-[var(--surface)] px-2 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] border border-[var(--border)] ml-1">Go</button>
 </form>
 </>
 }
 actions={<Link href={`/payments?kind=${activeKind}&new=1`} className={buttonClasses("primary")} data-guide="payments-new"><Plus size={16} />New payment</Link>}
 >
 <ScrollableTable
 total={paymentRows.length}
 empty={<p className="py-8 text-center text-sm text-[var(--text-muted)]">No payments yet.</p>}
 className="overflow-hidden"
 data-guide="payments-list"
 head={
 <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]">
 <th className="px-5 py-3 font-semibold">Date</th>
 <th className="px-3 py-3 font-semibold">Account</th>
 <th className="px-3 py-3 font-semibold hidden md:table-cell">Method / Source</th>
 <th className="px-3 py-3 text-right font-semibold">Amount</th>
 <th className="px-3 py-3 text-right font-semibold hidden md:table-cell">Unused</th>
 <th className="px-3 py-3 font-semibold hidden lg:table-cell">By</th>
 <th className="px-5 py-3 text-right font-semibold">Actions</th>
 </tr>
 }
 >
 {paymentRows.map((row) => (
 <tr key={row.id} className="hover:bg-[var(--surface)]">
 <td className="whitespace-nowrap px-5 py-3 text-[var(--text)]">{formatDateTime(row.payment_date)}</td>
 <td className="px-3 py-3">
 <p className="font-medium text-[var(--text)]">{row.account_name}</p>
 <p className="text-xs text-[var(--text-muted)]">{row.account_code}{row.receipt_no ? ` · #${row.receipt_no}` :""}</p>
 </td>
 <td className="px-3 py-3 hidden md:table-cell">
 <div className="flex flex-wrap gap-1">
 <Badge tone="slate">{paymentMethodLabel[row.pay_method] ?? `Method ${row.pay_method}`}</Badge>
 {row.credit_source === "OVERPAYMENT" ? <Badge tone="amber">Overpayment</Badge> : null}
 {row.credit_source === "CREDIT_NOTE" || row.credit_source === "CREDIT_NOTE_REFUND" ? <Badge tone="emerald">Credit Note</Badge> : null}
 {row.pay_method === 2 ? <Badge tone="sky">{activeKind === "customer" ? "Retainer Apply" : "Credit Apply"}</Badge> : null}
 {row.pay_method === 3 ? <Badge tone="rose">{activeKind === "customer" ? "Retainer Refund" : "Credit Refund"}</Badge> : null}
 </div>
 </td>
 <td className="px-3 py-3 text-right font-medium text-[var(--text)]">{formatMoney(Number(row.amount))}</td>
 <td className="px-3 py-3 text-right text-[var(--text)] hidden md:table-cell">{Number(row.unused) > 0 ? formatMoney(Number(row.unused)) :"—"}</td>
 <td className="px-3 py-3 text-xs text-[var(--text-muted)] hidden lg:table-cell">{row.created_by ?? "—"}</td>
 <td className="px-5 py-3 text-right">
 <div className="inline-flex items-center gap-1">
 <Link href={`/payments?kind=${activeKind}&view=${row.id}${from ? `&from=${from}` :""}${to ? `&to=${to}` :""}`} className="rounded-md px-2 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-alt)]">View</Link>
 <a href={`/api/print/receipt?id=${row.id}&kind=${activeKind}`} target="_blank" className="rounded-md px-2 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--row-hover)] hover:text-[var(--text)]" title="Print">Print</a>
 <form action={deletePayment.bind(null, activeKind, row.id)}>
 <ConfirmSubmit message="Delete this payment? Its allocations will be reversed and the affected documents reopened." className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600">
 <Trash2 size={15} />
 </ConfirmSubmit>
 </form>
 </div>
 </td>
 </tr>
 ))}
 </ScrollableTable>

 <div className="space-y-6">
 {view ? (
 <Card>
 <CardHeader><CardTitle>Payment details</CardTitle></CardHeader>
 <CardBody className="space-y-2 text-sm">
 {viewDetails.length === 0 ? <p className="text-[var(--text-muted)]">No allocated documents.</p> : viewDetails.map((d) => (
 <div key={d.doc_id} className="flex items-center justify-between rounded-lg border border-[var(--border)] px-3 py-2">
 <span className="text-[var(--text)]">#{d.doc_number}</span>
 <span className="font-medium">{formatMoney(Number(d.amount_paid))}</span>
 </div>
 ))}
 </CardBody>
 </Card>
 ) : null}

 <Card>
 <CardHeader className="flex-row items-center justify-between gap-3">
 <div className="flex items-center gap-2">
 <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-teal)]/10 text-[var(--color-teal)]"><Banknote size={18} /></div>
 <div>
 <CardTitle>Record payment</CardTitle>
 <p className="mt-0.5 text-xs text-[var(--text-muted)]">Cash/bank receipt or payment. For retainer/credit balance use Retainers/Credits.</p>
 </div>
 </div>
 </CardHeader>
 <CardBody>
 {accountOptions.length === 0 ? (
 <p className="text-sm text-[var(--text-muted)]">Add a {activeKind} account before recording payments.</p>
 ) : (
 <PaymentForm key={`${initialAccountId}-${doc ?? ""}`} kind={activeKind} accounts={(() => { const top = accountOptions.slice(0, 50); if (initialAccountId && !top.some(a => a.id === initialAccountId)) { const linked = accountOptions.find(a => a.id === initialAccountId); if (linked) top.unshift(linked); } return top; })()} initialDocs={initialDocOptions} initialAccountId={initialAccountId} initialDocId={doc ??""} />
 )}
 </CardBody>
 </Card>
 </div>
 </SplitWorkspace>
 </div>
 );
}
