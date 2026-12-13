import Link from "next/link";
import { Banknote, Search, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { DateRangeFilter, validDateParam } from "@/components/ui/date-range";
import { Flash } from "@/components/ui/flash";
import { Input } from "@/components/ui/form-controls";
import { SplitWorkspace } from "@/components/ui/split-workspace";
import { requireSession } from "@/lib/auth";
import {
  getPaymentDetails,
  listAccounts,
  listPayments,
  openPaymentDocuments,
} from "@/lib/procedures";
import { formatDate, formatMoney } from "@/lib/utils";
import { paymentMethodLabel } from "@/lib/validation";
import { accountDisplayName } from "@/lib/accounts";

import { deletePayment } from "./actions";
import { PaymentForm } from "./payment-form";

export const instant = false;

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; q?: string; view?: string; from?: string; to?: string; account?: string; doc?: string; flash?: string; error?: string }>;
}) {
  const session = await requireSession();
  const { kind = "customer", q = "", view, from: fromParam, to: toParam, account, doc, flash, error } = await searchParams;
  const activeKind = kind === "distributor" ? "distributor" : "customer";
  const from = validDateParam(fromParam);
  const to = validDateParam(toParam);

  const [rows, accounts] = await Promise.all([
    listPayments(session.shopId, activeKind, q, from, to),
    listAccounts(session.shopId, activeKind),
  ]);

  // Exclude retainer/credit-balance transactions from the normal payments list;
  // they live in /retainers and /credits.
  const paymentRows = rows.filter((r) => !(r.pay_method === 2 || r.pay_method === 3 || Number(r.unused) > 0));

  const accountOptions = accounts.map((account) => ({
    id: account.id,
    code: account.code,
    name: accountDisplayName({
      salutation: account.salutation,
      firstName: account.first_name,
      middleName: account.middle_name,
      lastName: account.last_name,
      parent: account.parent,
    }),
  }));

  // A Pay link from a bill or invoice preselects the account and document.
  const initialAccountId = accountOptions.some((row) => row.id === account)
    ? (account ?? "")
    : (accountOptions[0]?.id ?? "");

  const [viewDetails, initialDocs] = await Promise.all([
    view ? getPaymentDetails(session.shopId, activeKind, view) : Promise.resolve([]),
    openPaymentDocuments(session.shopId, activeKind, initialAccountId)
  ]);

  const initialDocOptions = initialDocs.map((doc) => ({
    ...doc,
    doc_date: new Date(doc.doc_date).toISOString().slice(0, 10),
    doc_amount: Number(doc.doc_amount),
    balance: Number(doc.balance),
  }));

  const total = paymentRows.reduce((sum, row) => sum + Number(row.amount), 0);

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Payments</h1>
          <p className="mt-1 text-sm text-slate-500">
            {paymentRows.length} {activeKind} payment{paymentRows.length === 1 ? "" : "s"} · total {formatMoney(total)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Retainer/credit balance transactions are managed in <Link href="/retainers" className="font-medium text-emerald-700 hover:underline">Retainers</Link> and <Link href="/credits" className="font-medium text-emerald-700 hover:underline">Credits</Link>.</p>
        </div>
        <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          {["customer", "distributor"].map((item) => (
            <Link
              key={item}
              href={`/payments?kind=${item}${from ? `&from=${from}` : ""}${to ? `&to=${to}` : ""}`}
              className={
                activeKind === item
                  ? "rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-sm"
                  : "rounded-md px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
              }
            >
              {item === "customer" ? "Customer receipts" : "Distributor payments"}
            </Link>
          ))}
        </div>
      </div>

      <Flash message={flash} />
      {error ? <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{error}</p> : null}

      <SplitWorkspace
        gridClassName="grid gap-6 xl:grid-cols-[minmax(0,1fr)_460px]"
        toolbar={
          <>
            <form className="relative w-full sm:w-72">
              <input type="hidden" name="kind" value={activeKind} />
              {from ? <input type="hidden" name="from" value={from} /> : null}
              {to ? <input type="hidden" name="to" value={to} /> : null}
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input name="q" defaultValue={q} placeholder="Search account or receipt..." className="pl-8" />
            </form>
            <DateRangeFilter action="/payments" from={from} to={to} hidden={{ kind: activeKind, q }} active={Boolean(from || to)} />
          </>
        }
      >
        <Card className="overflow-hidden">
          {paymentRows.length === 0 ? (
            <CardBody><p className="py-8 text-center text-sm text-slate-500">No payments yet.</p></CardBody>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                    <th className="px-5 py-3 font-semibold">Date</th>
                    <th className="px-3 py-3 font-semibold">Account</th>
                    <th className="px-3 py-3 font-semibold">Method</th>
                    <th className="px-3 py-3 text-right font-semibold">Amount</th>
                    <th className="px-3 py-3 text-right font-semibold">Unused</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paymentRows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-5 py-3 text-slate-600">{formatDate(row.payment_date)}</td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-slate-900">{row.account_name}</p>
                        <p className="text-xs text-slate-500">{row.account_code}{row.receipt_no ? ` · #${row.receipt_no}` : ""}</p>
                      </td>
                      <td className="px-3 py-3"><Badge tone="slate">{paymentMethodLabel[row.pay_method] ?? `Method ${row.pay_method}`}</Badge></td>
                      <td className="px-3 py-3 text-right font-medium text-slate-900">{formatMoney(Number(row.amount))}</td>
                      <td className="px-3 py-3 text-right text-slate-600">{Number(row.unused) > 0 ? formatMoney(Number(row.unused)) : "—"}</td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Link href={`/payments?kind=${activeKind}&view=${row.id}${from ? `&from=${from}` : ""}${to ? `&to=${to}` : ""}`} className="rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100">View</Link>
                          <form action={deletePayment.bind(null, activeKind, row.id)}>
                            <ConfirmSubmit message="Delete this payment? Its allocations will be reversed and the affected documents reopened." className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600">
                              <Trash2 size={15} />
                            </ConfirmSubmit>
                          </form>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="space-y-6">
          {view ? (
            <Card>
              <CardHeader><CardTitle>Payment details</CardTitle></CardHeader>
              <CardBody className="space-y-2 text-sm">
                {viewDetails.length === 0 ? <p className="text-slate-500">No allocated documents.</p> : viewDetails.map((d) => (
                  <div key={d.doc_id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                    <span className="text-slate-600">#{d.doc_number}</span>
                    <span className="font-medium">{formatMoney(Number(d.amount_paid))}</span>
                  </div>
                ))}
              </CardBody>
            </Card>
          ) : null}

          <Card>
            <CardHeader className="flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700"><Banknote size={18} /></div>
                <div>
                  <CardTitle>Record payment</CardTitle>
                  <p className="mt-0.5 text-xs text-slate-500">Cash/bank receipt or payment. For retainer/credit balance use Retainers/Credits.</p>
                </div>
              </div>
            </CardHeader>
            <CardBody>
              {accountOptions.length === 0 ? (
                <p className="text-sm text-slate-500">Add a {activeKind} account before recording payments.</p>
              ) : (
                <PaymentForm kind={activeKind} accounts={accountOptions} initialDocs={initialDocOptions} initialAccountId={initialAccountId} initialDocId={doc ?? ""} />
              )}
            </CardBody>
          </Card>
        </div>
      </SplitWorkspace>
    </div>
  );
}

