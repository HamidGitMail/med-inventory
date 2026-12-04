import Link from "next/link";
import { Banknote, Plus, Search, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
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
  searchParams: Promise<{ kind?: string; q?: string; view?: string; flash?: string; error?: string }>;
}) {
  const session = await requireSession();
  const { kind = "customer", q = "", view, flash, error } = await searchParams;
  const activeKind = kind === "distributor" ? "distributor" : "customer";

  const [rows, accountRows, selectedDetails] = await Promise.all([
    listPayments(session.shopId, activeKind, q),
    listAccounts(session.shopId, activeKind === "customer" ? "customer" : "distributor", ""),
    view ? getPaymentDetails(session.shopId, activeKind, view) : Promise.resolve([]),
  ]);

  const initialAccountId = accountRows[0]?.id ?? "";
  const initialDocs = initialAccountId
    ? await openPaymentDocuments(session.shopId, activeKind, initialAccountId)
    : [];

  const accounts = accountRows.map((row) => ({
    id: row.id,
    code: row.code,
    name: accountDisplayName({
      salutation: row.salutation,
      firstName: row.first_name,
      middleName: row.middle_name,
      lastName: row.last_name,
      parent: row.parent,
    }),
  }));

  const total = rows.reduce((sum, row) => sum + Number(row.amount), 0);

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Payments</h1>
          <p className="mt-1 text-sm text-slate-500">
            {rows.length} {activeKind} payment{rows.length === 1 ? "" : "s"} · total {formatMoney(total)}
          </p>
        </div>
        <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          {["customer", "distributor"].map((item) => (
            <Link
              key={item}
              href={`/payments?kind=${item}`}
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
      {error ? <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p> : null}

      <SplitWorkspace gridClassName="grid gap-6 xl:grid-cols-[minmax(0,1fr)_460px]">
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Payment list</CardTitle>
            <form method="get" className="relative w-full sm:w-56">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="hidden" name="kind" value={activeKind} />
              <Input name="q" defaultValue={q} placeholder="Receipt, account, memo…" className="pl-9" />
            </form>
          </CardHeader>

          {rows.length === 0 ? (
            <CardBody>
              <div className="rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center">
                <Banknote className="mx-auto mb-3 text-slate-300" size={28} />
                <p className="text-sm font-medium text-slate-700">No payments yet.</p>
                <p className="mt-1 text-sm text-slate-500">Record a payment using the form on the right.</p>
              </div>
            </CardBody>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-3 font-semibold">Date</th>
                    <th className="px-3 py-3 font-semibold">Account</th>
                    <th className="px-3 py-3 font-semibold">Method</th>
                    <th className="px-3 py-3 text-right font-semibold">Amount</th>
                    <th className="px-3 py-3 text-right font-semibold">Unused</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-5 py-3 text-slate-600">{formatDate(row.payment_date)}</td>
                      <td className="px-3 py-3">
                        <Link href={`/payments?kind=${activeKind}&view=${row.id}`} className="font-medium text-slate-900 hover:text-emerald-700">{row.account_name}</Link>
                        <p className="text-xs text-slate-500">{row.account_code}{row.receipt_no ? ` · ${row.receipt_no}` : ""}</p>
                      </td>
                      <td className="px-3 py-3"><Badge tone="slate">{paymentMethodLabel[row.pay_method] ?? "Payment"}</Badge></td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-medium text-slate-800">{formatMoney(row.amount)}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right text-slate-600">{formatMoney(row.unused)}</td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end">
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
          <Card className="h-fit">
            <CardHeader><CardTitle>New payment</CardTitle></CardHeader>
            <CardBody>
              <PaymentForm key={`${activeKind}-${initialAccountId}`} kind={activeKind} accounts={accounts} initialDocs={initialDocs.map((d) => ({ doc_id: d.doc_id, doc_number: d.doc_number, doc_date: formatDate(d.doc_date) === "-" ? "" : new Date(d.doc_date).toISOString().slice(0,10), doc_amount: Number(d.doc_amount), balance: Number(d.balance) }))} />
            </CardBody>
          </Card>

          {view ? (
            <Card>
              <CardHeader><CardTitle>Payment details</CardTitle></CardHeader>
              <CardBody>
                {selectedDetails.length === 0 ? (
                  <p className="text-sm text-slate-500">No allocations for this payment.</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {selectedDetails.map((detail) => (
                      <li key={`${detail.doc_id}-${detail.doc_number}`} className="flex justify-between rounded-lg border border-slate-200 px-3 py-2">
                        <span className="text-slate-700">#{detail.doc_number}</span>
                        <span className="font-medium text-slate-900">{formatMoney(detail.amount_paid)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          ) : null}
        </div>
      </SplitWorkspace>
    </div>
  );
}

