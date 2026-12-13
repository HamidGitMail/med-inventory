import Link from "next/link";
import { FileText, ListChecks, Pencil, Plus, Search, Trash2, Users } from "lucide-react";

import { Badge, domainTone } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { StatefulForm } from "@/components/ui/stateful-form";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Flash } from "@/components/ui/flash";
import { Input } from "@/components/ui/form-controls";
import { SplitWorkspace } from "@/components/ui/split-workspace";
import { accountDisplayName } from "@/lib/accounts";
import { requireSession } from "@/lib/auth";
import {
  accountCounts,
  getAccount,
  getAccountBalances,
  getAccountContacts,
  getAccountStatement,
  listAccountItems,
  listItems,
  listAccounts,
  listGroups,
  nextAccountCodes,
} from "@/lib/procedures";
import { formatDate, formatMoney } from "@/lib/utils";
import { paymentMethodLabel, type AccountType } from "@/lib/validation";

import { AccountForm, type AccountDefaults } from "./account-form";
import { deleteAccount, saveAccountItems } from "./actions";

const tabs = [
  { key: "all", label: "All" },
  { key: "customer", label: "Customers" },
  { key: "distributor", label: "Distributors" },
] as const;

function statusBadge(status: number) {
  if (status === 2) return <Badge tone="amber">Inactive</Badge>;
  if (status === 3) return <Badge tone="slate">Closed</Badge>;
  return <Badge tone="emerald">Active</Badge>;
}

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{
    kind?: string;
    q?: string;
    edit?: string;
    statement?: string;
    items?: string;
    flash?: string;
    error?: string;
  }>;
}) {
  const session = await requireSession();
  const {
    kind = "all",
    q = "",
    edit,
    statement,
    items,
    flash,
    error,
  } = await searchParams;

  const activeTab = tabs.some((tab) => tab.key === kind) ? kind : "all";

  const [accountRows, counts, groups, nextCodes, editingAccount, statementAccount, statementBalances, statementRows, itemsAccount, allItems, allowedItems] =
    await Promise.all([
      listAccounts(session.shopId, activeTab, q),
      accountCounts(session.shopId),
      listGroups(session.shopId),
      nextAccountCodes(session.shopId),
      edit ? getAccount(session.shopId, edit) : Promise.resolve(null),
      statement ? getAccount(session.shopId, statement) : Promise.resolve(null),
      statement ? getAccountBalances(session.shopId, statement) : Promise.resolve(null),
      statement ? getAccountStatement(session.shopId, statement) : Promise.resolve([]),
      items ? getAccount(session.shopId, items) : Promise.resolve(null),
      items ? listItems(session.shopId, "") : Promise.resolve([]),
      items ? listAccountItems(session.shopId, items) : Promise.resolve([]),
    ]);
  const allowedSet = new Set(allowedItems.map((row) => row.item_name));

  const accounts = accountRows.map((row) => ({
    id: row.id,
    code: row.code,
    salutation: row.salutation,
    firstName: row.first_name,
    middleName: row.middle_name,
    lastName: row.last_name,
    parent: row.parent,
    groupId: row.group_id,
    group: row.group_name ? { name: row.group_name } : null,
    isCustomer: row.is_customer,
    status: row.status,
    website: row.website,
    memo: row.memo,
    updatedAt: row.updated_at,
    phone: row.phone,
    mobile: row.mobile,
    email: row.email,
    address: [row.address1, row.city].filter(Boolean).join(", "),
    openingBalance: Number(row.opening_balance ?? 0),
    retainerAvailable: Number(row.retainer_available ?? 0),
    creditAvailable: Number(row.credit_available ?? 0),
    balance: Number(row.balance ?? 0),
  }));

  const customerCount = counts.customers;
  const distributorCount = counts.distributors;

  const accountGroups = groups
    .filter((group) => group.domain === "CUSTOMER" || group.domain === "DISTRIBUTOR")
    .map((group) => ({ id: group.id, name: group.name, domain: group.domain }));

  const editingContacts = editingAccount && edit ? await getAccountContacts(session.shopId, edit) : null;
  const editing: AccountDefaults | null = editingAccount
    ? {
        id: editingAccount.id,
        type: (editingAccount.is_customer ? "CUSTOMER" : "DISTRIBUTOR") as AccountType,
        code: editingAccount.code,
        salutation: editingAccount.salutation,
        firstName: editingAccount.first_name,
        middleName: editingAccount.middle_name,
        lastName: editingAccount.last_name,
        parent: editingAccount.parent,
        groupId: editingAccount.group_id,
        status: editingAccount.status,
        website: editingAccount.website,
        home: editingContacts?.home ?? "",
        workContact: editingContacts?.work_contact ?? "",
        fax: editingContacts?.fax ?? "",
        skype: editingContacts?.skype ?? "",
        facebook: editingContacts?.facebook ?? "",
        memo: editingAccount.memo,
        openingBalance: Number(editingAccount.opening_balance ?? 0),
        openingDate: editingAccount.opening_date
          ? new Date(editingAccount.opening_date).toISOString().slice(0, 10)
          : null,
        creditDays: Number(editingAccount.credit_days ?? 0),
        licenseNumber: editingAccount.license_number,
        gstTinNumber: editingAccount.gst_tin_number,
        cstNumber: editingAccount.cst_number,
        phone: editingAccount.phone,
        mobile: editingAccount.mobile,
        email: editingAccount.email,
        address1: editingAccount.address1,
        city: editingAccount.city,
        state: editingAccount.state,
        zip: editingAccount.zip,
      }
    : null;

  const tabCount = (key: string) =>
    key === "customer" ? customerCount : key === "distributor" ? distributorCount : customerCount + distributorCount;

  const tabHref = (key: string) =>
    key === "all" ? "/accounts" : `/accounts?kind=${key}`;

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Accounts
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {customerCount} customer{customerCount === 1 ? "" : "s"} ·{" "}
            {distributorCount} distributor{distributorCount === 1 ? "" : "s"}
            {q ? ` · matching “${q}”` : ""}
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
          That account could not be found. Pick another from the list below.
        </p>
      ) : null}

      <SplitWorkspace
        gridClassName="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]"
        toolbar={
          <>
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              {tabs.map((tab) => (
                <Link
                  key={tab.key}
                  href={tabHref(tab.key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                    activeTab === tab.key
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                  <span className="ml-1.5 text-slate-400">{tabCount(tab.key)}</span>
                </Link>
              ))}
            </div>

            <form method="get" className="relative w-full sm:w-64">
              {activeTab !== "all" ? (
                <input type="hidden" name="kind" value={activeTab} />
              ) : null}
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <Input
                name="q"
                defaultValue={q}
                placeholder="Search code, name, group…"
                className="pl-9"
              />
            </form>
          </>
        }
        actions={
          <Link href="/accounts" className={buttonClasses("primary")}>
            <Plus size={16} />
            New account
          </Link>
        }
      >
        <Card className="overflow-hidden">

          {accounts.length === 0 ? (
            <CardBody>
              <div className="rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center">
                <span className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-400">
                  <Users size={18} />
                </span>
                <p className="text-sm font-medium text-slate-700">
                  {q
                    ? "No accounts match your search."
                    : activeTab === "customer"
                      ? "No customers yet."
                      : activeTab === "distributor"
                        ? "No distributors yet."
                        : "No accounts yet."}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {q
                    ? "Try a different search, or clear the search box."
                    : "Add your first account using the form on the right."}
                </p>
              </div>
            </CardBody>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                    <th className="px-5 py-3 font-semibold">Code</th>
                    <th className="px-3 py-3 font-semibold">Name</th>
                    <th className="px-3 py-3 font-semibold">Group</th>
                    <th className="px-3 py-3 font-semibold">Contact</th>
                    <th className="px-3 py-3 text-right font-semibold">Balance</th>
                    <th className="px-3 py-3 font-semibold">Status</th>
                    <th className="px-3 py-3 font-semibold">Updated</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {accounts.map((account) => {
                    const type = account.isCustomer ? "CUSTOMER" : "DISTRIBUTOR";

                    return (
                      <tr key={account.id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-slate-500">
                          {account.code}
                        </td>
                        <td className="px-3 py-3">
                          <Link
                            href={`/accounts?edit=${account.id}`}
                            className="font-medium text-slate-900 hover:text-emerald-700"
                          >
                            {accountDisplayName(account)}
                          </Link>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <Badge tone={domainTone[type] ?? "slate"}>
                              {account.isCustomer ? "Customer" : "Distributor"}
                            </Badge>
                            {account.parent ? (
                              <span className="truncate text-xs text-slate-500">
                                {account.parent}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          {account.group ? (
                            <Badge tone="slate">{account.group.name}</Badge>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          <div>{account.mobile ?? account.phone ?? account.email ?? "—"}</div>
                          {account.address ? (
                            <div className="mt-0.5 max-w-[18rem] truncate text-xs text-slate-500">
                              {account.address}
                            </div>
                          ) : null}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                          <div className="font-medium text-slate-900">
                            {formatMoney(account.balance)}
                          </div>
                          {(account.isCustomer ? account.retainerAvailable : account.creditAvailable) > 0 ? (
                            <div className="text-xs text-emerald-700">
                              {account.isCustomer ? "Retainer" : "Credit"}{" "}
                              {formatMoney(account.isCustomer ? account.retainerAvailable : account.creditAvailable)}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-3 py-3">{statusBadge(account.status)}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-500">
                          {formatDate(account.updatedAt)}
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <Link
                              href={`/accounts?statement=${account.id}`}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              aria-label={`Statement for ${accountDisplayName(account)}`}
                            >
                              <FileText size={15} />
                            </Link>
                            <Link
                              href={`/accounts?items=${account.id}`}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              aria-label={`Allowed items for ${accountDisplayName(account)}`}
                            >
                              <ListChecks size={15} />
                            </Link>
                            <Link
                              href={`/accounts?edit=${account.id}`}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              aria-label={`Edit ${accountDisplayName(account)}`}
                            >
                              <Pencil size={15} />
                            </Link>
                            <form action={deleteAccount.bind(null, account.id)}>
                              <ConfirmSubmit
                                message={`Delete “${accountDisplayName(account)}”? This also removes the address and contact details. It is blocked if the account has invoices, bills, receipts, credit notes, a held retainer/credit, or statement history.`}
                                className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 size={15} />
                              </ConfirmSubmit>
                            </form>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {itemsAccount ? (
          <Card>
            <CardHeader className="flex items-center justify-between gap-3">
              <CardTitle>
                Allowed items · {accountDisplayName({
                  salutation: itemsAccount.salutation,
                  firstName: itemsAccount.first_name,
                  middleName: itemsAccount.middle_name,
                  lastName: itemsAccount.last_name,
                  parent: itemsAccount.parent,
                })}
              </CardTitle>
              <div className="flex items-center gap-3">
                {statementAccount ? <a href={`/api/print/statement?id=${statementAccount.id}`} target="_blank" className="text-xs font-medium text-emerald-700 hover:text-emerald-800">Print / PDF</a> : null}
                <Link href="/accounts" className="text-xs font-medium text-slate-500 hover:text-slate-900">Close</Link>
              </div>
            </CardHeader>
            <CardBody className="space-y-4">
              <p className="text-xs text-slate-500">
                Tick the items this account is billed with. Leave all unticked to allow every item.
              </p>
              <StatefulForm action={saveAccountItems} className="space-y-4">
                <input type="hidden" name="accountId" value={itemsAccount.id} />
                <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                  {allItems.length === 0 ? (
                    <p className="p-3 text-sm text-slate-500">No items yet.</p>
                  ) : (
                    allItems.map((item) => (
                      <label key={item.id} className="flex items-center gap-3 px-3 py-2 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          name="items"
                          value={item.name}
                          defaultChecked={allowedSet.has(item.name)}
                          className="size-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        {item.name}
                      </label>
                    ))
                  )}
                </div>
                <button type="submit" className={buttonClasses("primary")}>Save allowed items</button>
              </StatefulForm>
            </CardBody>
          </Card>
        ) : null}

        {statementAccount && statementBalances ? (
          <Card>
            <CardHeader className="flex items-center justify-between gap-3">
              <CardTitle>
                Statement · {accountDisplayName({
                  salutation: statementAccount.salutation,
                  firstName: statementAccount.first_name,
                  middleName: statementAccount.middle_name,
                  lastName: statementAccount.last_name,
                  parent: statementAccount.parent,
                })}
              </CardTitle>
              <div className="flex items-center gap-3">
                {statementAccount ? <a href={`/api/print/statement?id=${statementAccount.id}`} target="_blank" className="text-xs font-medium text-emerald-700 hover:text-emerald-800">Print / PDF</a> : null}
                <Link href="/accounts" className="text-xs font-medium text-slate-500 hover:text-slate-900">Close</Link>
              </div>
            </CardHeader>
            <CardBody className="space-y-4">
              <div className="mb-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                  <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    {statementBalances.is_customer ? "Opening retainer" : "Opening credit"}
                  </div>
                  <div className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{formatMoney(Number(statementBalances.opening_balance ?? 0))}</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                  <div className="text-xs font-medium uppercase tracking-wider text-slate-400">Open balance</div>
                  <div className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{formatMoney(Number(statementBalances.balance))}</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                  <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    {statementBalances.is_customer ? "Retainer available" : "Credit available"}
                  </div>
                  <div className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
                    {formatMoney(Number(statementBalances.is_customer ? statementBalances.retainer_available : statementBalances.credit_available))}
                  </div>
                </div>
              </div>

              {statementRows.length === 0 ? (
                <p className="text-sm text-slate-500">No documents or payments for this account yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                        <th className="py-2 pr-3 font-semibold">Date</th>
                        <th className="py-2 pr-3 font-semibold">Entry</th>
                        <th className="py-2 pr-3 text-right font-semibold">Amount</th>
                        <th className="py-2 text-right font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {statementRows.map((row) => (
                        <tr key={`${row.entry_kind}-${row.entry_id}`}>
                          <td className="whitespace-nowrap py-2 pr-3 text-slate-600">{formatDate(row.entry_date)}</td>
                          <td className="py-2 pr-3">
                            {row.entry_kind === "document" ? (
                              <span className="font-medium text-slate-800">
                                {statementBalances.is_customer ? "Invoice" : "Bill"} #{row.reference}
                              </span>
                            ) : row.entry_kind === "opening" ? (
                              <span className="font-medium text-slate-800">
                                {statementBalances.is_customer ? "Opening retainer" : "Opening credit"}
                              </span>
                            ) : row.entry_kind === "credit_note" ? (
                              <span className="font-medium text-slate-800">Credit note {row.reference}</span>
                            ) : (
                              <span className="font-medium text-slate-800">
                                {statementBalances.is_customer ? "Receipt" : "Payment"}
                                {row.reference ? ` · ${row.reference}` : ""}
                              </span>
                            )}
                            <div className="text-xs text-slate-500">
                              {row.entry_kind === "opening"
                                ? "Carried forward"
                                : row.entry_kind === "payment"
                                  ? paymentMethodLabel[Number(row.pay_method)] ?? ""
                                  : ""}
                            </div>
                          </td>
                          <td className="whitespace-nowrap py-2 pr-3 text-right font-medium text-slate-800">
                            {formatMoney(Number(row.amount))}
                          </td>
                          <td className="py-2 text-right text-xs text-slate-600">
                            {row.entry_kind === "document" || row.entry_kind === "credit_note" ? (
                              <>
                                {row.paid ? "Paid" : `Open ${formatMoney(Number(row.doc_balance))}`}
                              </>
                            ) : row.entry_kind === "opening" ? (
                              "Credit"
                            ) : Number(row.unused) > 0 ? (
                              `Unused ${formatMoney(Number(row.unused))}`
                            ) : (
                              ""
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardBody>
          </Card>
        ) : null}

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>{editing ? "Edit account" : "New account"}</CardTitle>
          </CardHeader>
          <CardBody>
            <AccountForm key={editing?.id ?? "new"} account={editing} groups={accountGroups} nextCodes={nextCodes} />
          </CardBody>
        </Card>
      </SplitWorkspace>
    </div>
  );
}



