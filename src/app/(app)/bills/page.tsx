import Link from "next/link";
import { Pencil, Plus, Search, Trash2, Truck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { DateRangeFilter, validDateParam } from "@/components/ui/date-range";
import { Flash } from "@/components/ui/flash";
import { Input } from "@/components/ui/form-controls";
import { LineItemsDialog } from "@/components/ui/line-items-dialog";
import { SplitWorkspace } from "@/components/ui/split-workspace";
import { accountDisplayName } from "@/lib/accounts";
import { requireSession } from "@/lib/auth";
import {
  getBill,
  getBillDetails,
  getQuickBill,
  listAccountItemRestrictions,
  listAccounts,
  listBills,
  listItems,
  nextBillNumber,
} from "@/lib/procedures";
import { formatDate, formatMoney } from "@/lib/utils";
import { billTypeLabel } from "@/lib/validation";

import { deleteBill, billLineItems } from "./actions";
import { BillForm, type LineDraft } from "./bill-form";

// Session and bill data are read per request.
export const instant = false;

const filters = [
  { key: "all", label: "All" },
  { key: "unpaid", label: "Unpaid" },
  { key: "paid", label: "Paid" },
];

const typeTone: Record<number, "sky" | "violet" | "amber"> = {
  1: "sky",
  2: "violet",
  3: "amber",
};

function dateInput(value: Date | string | null | undefined) {
  if (!value) return "";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

const decimal = (value: unknown) =>
  value === null || value === undefined ? "" : String(Number(value));

export default async function BillsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    filter?: string;
    from?: string;
    to?: string;
    edit?: string;
    flash?: string;
    error?: string;
  }>;
}) {
  const session = await requireSession();
  const {
    q = "",
    filter = "all",
    from: fromParam,
    to: toParam,
    edit,
    flash,
    error,
  } = await searchParams;

  const activeFilter = filters.some((item) => item.key === filter)
    ? filter
    : "all";
  const from = validDateParam(fromParam);
  const to = validDateParam(toParam);

  const [bills, accountRows, items, editingBill, editingLines, restrictionRows] =
    await Promise.all([
      listBills(session.shopId, activeFilter, q, from, to),
      listAccounts(session.shopId, "distributor", ""),
      listItems(session.shopId, ""),
      edit ? getBill(session.shopId, edit) : Promise.resolve(null),
      edit ? getBillDetails(session.shopId, edit) : Promise.resolve([]),
      listAccountItemRestrictions(session.shopId),
    ]);

  const restrictions: Record<string, string[]> = {};
  for (const row of restrictionRows) {
    (restrictions[row.account_id] ??= []).push(row.item_name);
  }
  const quickBill =
    editingBill && editingBill.bill_type === 2
      ? await getQuickBill(session.shopId, editingBill.bill_number)
      : null;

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

  const lines: LineDraft[] = editingLines.map((line) => ({
    itemName: line.item_name ?? "",
    pack: line.pack ?? "",
    qty: decimal(line.qty),
    totalUnits: line.total_units === null ? "" : String(line.total_units),
    batch: line.batch ?? "",
    mrp: decimal(line.mrp),
    expDate: dateInput(line.exp_date),
    rate: decimal(line.rate),
    discount: decimal(line.discount),
    vat: decimal(line.vat),
    free: decimal(line.free),
    hsnCode: line.hsn_code ?? "",
  }));

  const editing = editingBill
    ? (() => {
        const total = Number(editingBill.total_amount ?? 0);
        const vat = Number(editingBill.vat_amount ?? 0);
        const discount = Number(editingBill.discount_amount ?? 0);
        return {
          id: editingBill.id,
          accountId: editingBill.account_id,
          billNumber: editingBill.bill_number,
          billType: editingBill.bill_type,
          billDate: dateInput(editingBill.bill_date),
          memo: editingBill.memo,
          client: editingBill.client,
          amount: editingBill.bill_type === 3 ? total : 0,
          markup: total > 0 ? (vat / total) * 100 : 0,
          discountPct: total + vat > 0 ? (discount / (total + vat)) * 100 : 0,
        };
      })()
    : null;

  const nextNumber = editing ? null : await nextBillNumber(session.shopId);
  const openTotal = bills.reduce((sum, bill) => sum + Number(bill.balance), 0);

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Bills
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {bills.length} bill{bills.length === 1 ? "" : "s"}
            {q ? ` matching “${q}”` : ""} · open balance {formatMoney(openTotal)}
          </p>
        </div>
      </div>

      <Flash message={flash} />

      {error ? (
        <p
          role="alert"
          className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
        >
          {error}
        </p>
      ) : null}

      {edit && !editing ? (
        <p className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          That bill could not be found. Pick another from the list below.
        </p>
      ) : null}

      <SplitWorkspace
        gridClassName="grid gap-6 xl:grid-cols-[minmax(0,1fr)_620px]"
        toolbar={
          <>
            <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              {filters.map((item) => (
                <Link
                  key={item.key}
                  href={`/bills?filter=${item.key}${q ? `&q=${encodeURIComponent(q)}` : ""}${from ? `&from=${from}` : ""}${to ? `&to=${to}` : ""}`}
                  className={
                    activeFilter === item.key
                      ? "rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 shadow-sm"
                      : "rounded-md px-2.5 py-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                  }
                >
                  {item.label}
                </Link>
              ))}
            </div>
            <form method="get" className="relative w-full sm:w-56">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input type="hidden" name="filter" value={activeFilter} />
              {from ? <input type="hidden" name="from" value={from} /> : null}
              {to ? <input type="hidden" name="to" value={to} /> : null}
              <Input
                name="q"
                defaultValue={q}
                placeholder="Number, distributor, memo…"
                className="pl-9"
              />
            </form>
            <DateRangeFilter
              action="/bills"
              from={from}
              to={to}
              active={Boolean(from || to)}
              hidden={{ filter: activeFilter, q }}
            />
          </>
        }
        actions={
          <>
            {nextNumber ? (
              <span className="text-xs font-medium text-slate-500">
                Next #{nextNumber}
              </span>
            ) : null}
            <Link href="/bills" className={buttonClasses("primary")}>
              <Plus size={16} />
              New bill
            </Link>
          </>
        }
      >
        <Card className="overflow-hidden">

          {bills.length === 0 ? (
            <CardBody>
              <div className="rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center">
                <Truck className="mx-auto mb-3 text-slate-300" size={28} />
                <p className="text-sm font-medium text-slate-700">
                  {from || to
                    ? "No bills in that date range."
                    : q
                    ? "No bills match your search."
                    : activeFilter === "all"
                      ? "No bills yet."
                      : `No ${activeFilter} bills.`}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {from || to
                    ? "Widen the dates or clear them to see more."
                    : q
                    ? "Try a different search, or clear the search box."
                    : "Create your first purchase bill using the form on the right."}
                </p>
              </div>
            </CardBody>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                    <th className="px-5 py-3 font-semibold">#</th>
                    <th className="px-3 py-3 font-semibold">Date</th>
                    <th className="px-3 py-3 font-semibold">Distributor</th>
                    <th className="px-3 py-3 font-semibold">Type</th>
                    <th className="px-3 py-3 text-right font-semibold">Amount</th>
                    <th className="px-3 py-3 text-right font-semibold">Balance</th>
                    <th className="px-3 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bills.map((bill) => (
                    <tr key={bill.id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-slate-500">
                        #{bill.bill_number}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                        {formatDate(bill.bill_date)}
                      </td>
                      <td className="px-3 py-3">
                        <Link
                          href={`/bills?edit=${bill.id}`}
                          className="font-medium text-slate-900 hover:text-emerald-700"
                        >
                          {bill.account_name}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {bill.account_code}
                          {bill.client ? ` · ${bill.client}` : ""}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={typeTone[bill.bill_type] ?? "slate"}>
                          {billTypeLabel[bill.bill_type] ?? "Bill"}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-medium text-slate-800">
                        {formatMoney(bill.bill_amount)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right text-slate-600">
                        {formatMoney(bill.balance)}
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={bill.paid ? "emerald" : "amber"}>
                          {bill.paid ? "Paid" : "Unpaid"}
                        </Badge>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <LineItemsDialog
                            label="Items"
                            title={`Bill #${bill.bill_number}`}
                            subtitle={bill.account_name}
                            load={billLineItems.bind(null, bill.id)}
                          />
                          <a href={`/api/print/bill?id=${bill.id}`} target="_blank" className="rounded-md px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900" title="Print">Print</a>
                          {!bill.paid ? (
                            <Link
                              href={`/payments?kind=distributor&account=${bill.account_id}&doc=${bill.id}`}
                              className="rounded-md px-2 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                              title={`Pay bill #${bill.bill_number}`}
                            >
                              Pay
                            </Link>
                          ) : null}
                          <Link
                            href={`/bills?edit=${bill.id}`}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            aria-label={`Edit bill ${bill.bill_number}`}
                          >
                            <Pencil size={15} />
                          </Link>
                          <form action={deleteBill.bind(null, bill.id)}>
                            <ConfirmSubmit
                              message={`Delete bill #${bill.bill_number}? Its line items and receipts will be removed.`}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                            >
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

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>{editing ? "Edit bill" : "New bill"}</CardTitle>
          </CardHeader>
          <CardBody>
            <BillForm
              key={editing?.id ?? `new-${nextNumber ?? 0}`}
              bill={editing}
              lines={lines}
              accounts={accounts}
              items={items.map((item) => ({ name: item.name, pack: item.pack }))}
              restrictions={restrictions}
              quickPhone={quickBill?.phone ?? ""}
              quickAddress={quickBill?.address ?? ""}
              quickEmail={quickBill?.email ?? ""}
              nextNumber={nextNumber ?? editing?.billNumber ?? ""}
            />
          </CardBody>
        </Card>
      </SplitWorkspace>
    </div>
  );
}

