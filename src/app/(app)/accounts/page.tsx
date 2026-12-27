import Link from"next/link";
import { FileText, ListChecks, Pencil, Plus, Search, Trash2, Users } from"lucide-react";

import { Badge, domainTone } from"@/components/ui/badge";
import { buttonClasses } from"@/components/ui/button";
import { ExportMenu } from"@/components/ui/export-menu";
import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { AllowedItemsForm } from "./allowed-items-form";
import { ConfirmSubmit } from"@/components/ui/confirm-submit";
import { Flash } from"@/components/ui/flash";
import { Input } from"@/components/ui/form-controls";
import { ScrollableTable } from"@/components/ui/scrollable-table";
import { SplitWorkspace } from"@/components/ui/split-workspace";
import { accountDisplayName } from"@/lib/accounts";
import { AllowedItemsPicker } from"./allowed-items-picker";
import { requireSession } from"@/lib/auth";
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
} from"@/lib/procedures";
import { dateInput, formatDate, formatDateTime, formatMoney } from"@/lib/utils";
import { paymentMethodLabel, type AccountType } from"@/lib/validation";

import { AccountForm, type AccountDefaults } from"./account-form";
import { deleteAccount, saveAccountItems } from"./actions";

const tabs = [
 { key:"all", label:"All" },
 { key:"customer", label:"Customers" },
 { key:"distributor", label:"Distributors" },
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
 kind ="all",
 q ="",
 edit,
 statement,
 items,
 flash,
 error,
 } = await searchParams;

 const activeTab = tabs.some((tab) => tab.key === kind) ? kind :"all";

 const [accountRows, allAccountRows, counts, groups, nextCodes, editingAccount, statementAccount, statementBalances, statementRows, itemsAccount, allItems, allowedItems] =
 await Promise.all([
 listAccounts(session.shopId, activeTab, q),
 listAccounts(session.shopId, "all", ""),
 accountCounts(session.shopId),
 listGroups(session.shopId),
 nextAccountCodes(session.shopId),
 edit ? getAccount(session.shopId, edit) : Promise.resolve(null),
 statement ? getAccount(session.shopId, statement) : Promise.resolve(null),
 statement ? getAccountBalances(session.shopId, statement) : Promise.resolve(null),
 statement ? getAccountStatement(session.shopId, statement) : Promise.resolve([]),
 items ? getAccount(session.shopId, items) : Promise.resolve(null),
 items ? listItems(session.shopId,"") : Promise.resolve([]),
 items ? listAccountItems(session.shopId, items) : Promise.resolve([]),
 ]);
 const accounts = accountRows.map((row) => ({
 id: row.id,
 code: row.code,
 salutation: row.salutation,
 name: [row.first_name, row.middle_name, row.last_name].filter((p) => p && p.trim()).join(" "),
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
 address: [row.address1, row.city].filter(Boolean).join(","),
 openingBalance: Number(row.opening_balance ?? 0),
 retainerAvailable: Number(row.retainer_available ?? 0),
 creditAvailable: Number(row.credit_available ?? 0),
 balance: Number(row.balance ?? 0),
 }));

 const customerCount = counts.customers;
 const distributorCount = counts.distributors;

 const accountGroups = groups
 .filter((group) => group.domain ==="CUSTOMER" || group.domain ==="DISTRIBUTOR")
 .map((group) => ({ id: group.id, name: group.name, domain: group.domain }));

 const editingContacts = editingAccount && edit ? await getAccountContacts(session.shopId, edit) : null;
 const editing: AccountDefaults | null = editingAccount
 ? {
 id: editingAccount.id,
 type: (editingAccount.is_customer ?"CUSTOMER" :"DISTRIBUTOR") as AccountType,
 code: editingAccount.code,
 salutation: editingAccount.salutation,
 name: [editingAccount.first_name, editingAccount.middle_name, editingAccount.last_name].filter((p) => p && p.trim()).join(" "),
 parent: editingAccount.parent,
 groupId: editingAccount.group_id,
 status: editingAccount.status,
 website: editingAccount.website,
 home: editingContacts?.home ??"",
 workContact: editingContacts?.work_contact ??"",
 fax: editingContacts?.fax ??"",
 skype: editingContacts?.skype ??"",
 facebook: editingContacts?.facebook ??"",
 memo: editingAccount.memo,
 openingBalance: Number(editingAccount.opening_balance ?? 0),
 openingDate: editingAccount.opening_date
 ? dateInput(editingAccount.opening_date)
 : null,
 creditDays: Number(editingAccount.credit_days ?? 0),
 licenseNumber: editingAccount.license_number,
 gstTinNumber: editingAccount.gst_tin_number,
 cstNumber: editingAccount.cst_number,
 stateCode: editingAccount.state_code,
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
 key ==="customer" ? customerCount : key ==="distributor" ? distributorCount : customerCount + distributorCount;

 const tabHref = (key: string) =>
 key ==="all" ?"/accounts" : `/accounts?kind=${key}`;

 return (
 <div className="">
 <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
 <div>
 <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">
 Accounts
 </h1>
 <p className="mt-1 text-sm text-[var(--text-muted)]">
 {customerCount} customer{customerCount === 1 ?"" :"s"} ·{""}
 {distributorCount} distributor{distributorCount === 1 ?"" :"s"}
 {q ? ` · matching "${q}"` :""}
 </p>
 </div>
 </div>

 <Flash message={flash} />

 {error ? (
 <p
 role="alert"
 className="mb-5 rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
 >
 {error}
 </p>
 ) : null}

 {edit && !editing ? (
 <p className="mb-5 rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
 That account could not be found. Pick another from the list below.
 </p>
 ) : null}

 <SplitWorkspace
 toolbar={
 <>
 <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[var(--surface-alt)] p-1" data-guide="accounts-filters">
 {tabs.map((tab) => (
 <Link
 key={tab.key}
 href={tabHref(tab.key)}
 className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
 activeTab === tab.key
 ?"bg-[var(--surface)] text-[var(--text)] shadow-card"
 :"text-[var(--text)] hover:text-[var(--text)]"
 }`}
 >
 {tab.label}
 <span className="ml-1.5 text-[var(--text-muted)]">{tabCount(tab.key)}</span>
 </Link>
 ))}
 </div>

 <form method="get" className="relative w-full sm:w-64" data-guide="accounts-search">
 {activeTab !=="all" ? (
 <input type="hidden" name="kind" value={activeTab} />
 ) : null}
 <Search
 size={15}
 className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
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
 <div className="flex items-center gap-2" data-guide="accounts-actions">
 <ExportMenu view="accounts" />
 <Link href="/accounts" className={buttonClasses("primary")}>
 <Plus size={16} />
 New account
 </Link>
 </div>
 }
 >
 <ScrollableTable
 total={accounts.length}
 empty={
 <div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] px-6 py-12 text-center">
 <span className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-full bg-[var(--surface-alt)] text-[var(--text-muted)]">
 <Users size={18} />
 </span>
 <p className="text-sm font-medium text-[var(--text)]">
 {q
 ?"No accounts match your search."
 : activeTab ==="customer"
 ?"No customers yet."
 : activeTab ==="distributor"
 ?"No distributors yet."
 :"No accounts yet."}
 </p>
 <p className="mt-1 text-sm text-[var(--text-muted)]">
 {q
 ?"Try a different search, or clear the search box."
 :"Add your first account using the form on the right."}
 </p>
 </div>
 }
 className="overflow-hidden"
 data-guide="accounts-table"
 head={
 <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]">
 <th className="px-5 py-3 font-semibold">Code</th>
 <th className="px-3 py-3 font-semibold">Name</th>
 <th className="px-3 py-3 font-semibold hidden md:table-cell">Group</th>
 <th className="px-3 py-3 font-semibold hidden md:table-cell">Contact</th>
 <th className="px-3 py-3 text-right font-semibold">Balance</th>
 <th className="px-3 py-3 font-semibold hidden md:table-cell">Status</th>
 <th className="px-3 py-3 font-semibold hidden md:table-cell">Updated</th>
 <th className="px-5 py-3 text-right font-semibold">Actions</th>
 </tr>
 }
 >
 {accounts.map((account) => {
 const type = account.isCustomer ?"CUSTOMER" :"DISTRIBUTOR";

 return (
 <tr key={account.id} className="hover:bg-[var(--surface)]">
 <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-[var(--text-muted)]">
 {account.code}
 </td>
 <td className="px-3 py-3">
 <Link
 href={`/accounts?edit=${account.id}`}
 className="font-medium text-[var(--text)] hover:text-[var(--color-teal)]"
 >
 {accountDisplayName(account)}
 </Link>
 <div className="mt-0.5 flex items-center gap-1.5">
 <Badge tone={domainTone[type] ??"slate"}>
 {account.isCustomer ?"Customer" :"Distributor"}
 </Badge>
 {account.parent ? (
 <span className="truncate text-xs text-[var(--text-muted)]">
 {account.parent}
 </span>
 ) : null}
 </div>
 </td>
 <td className="px-3 py-3 hidden md:table-cell">
 {account.group ? (
 <Badge tone="slate">{account.group.name}</Badge>
 ) : (
 <span className="text-[var(--text-muted)]">—</span>
 )}
 </td>
 <td className="px-3 py-3 text-[var(--text)] hidden md:table-cell">
 <div>{account.mobile ?? account.phone ?? account.email ??"—"}</div>
 {account.address ? (
 <div className="mt-0.5 max-w-[18rem] truncate text-xs text-[var(--text-muted)]">
 {account.address}
 </div>
 ) : null}
 </td>
 <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
 <div className="font-medium text-[var(--text)]">
 {formatMoney(account.balance)}
 </div>
 {(account.isCustomer ? account.retainerAvailable : account.creditAvailable) > 0 ? (
 <div className="text-xs text-[var(--color-teal)]">
 {account.isCustomer ?"Retainer" :"Credit"}{" "}
 {formatMoney(account.isCustomer ? account.retainerAvailable : account.creditAvailable)}
 </div>
 ) : null}
 </td>
 <td className="px-3 py-3 hidden md:table-cell">{statusBadge(account.status)}</td>
 <td className="whitespace-nowrap px-3 py-3 text-[var(--text-muted)] hidden md:table-cell">
 {formatDateTime(account.updatedAt)}
 </td>
 <td className="px-5 py-3">
 <div className="flex items-center justify-end gap-1">
 <Link
 href={`/accounts?statement=${account.id}`}
 className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
 aria-label={`Statement for ${accountDisplayName(account)}`}
 >
 <FileText size={15} />
 </Link>
 <Link
 href={`/accounts?items=${account.id}`}
 className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
 aria-label={`Allowed items for ${accountDisplayName(account)}`}
 >
 <ListChecks size={15} />
 </Link>
 <Link
 href={`/accounts?edit=${account.id}`}
 className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
 aria-label={`Edit ${accountDisplayName(account)}`}
 >
 <Pencil size={15} />
 </Link>
 <form action={deleteAccount.bind(null, account.id)}>
 <ConfirmSubmit
 message={`Delete "${accountDisplayName(account)}"? This also removes the address and contact details. It is blocked if the account has invoices, bills, receipts, credit notes, a held retainer/credit, or statement history.`}
 className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600"
 >
 <Trash2 size={15} />
 </ConfirmSubmit>
 </form>
 </div>
 </td>
 </tr>
 );
 })}
 </ScrollableTable>

       {itemsAccount ? (
        <Card data-guide="accounts-allowed-items">
          <CardHeader className="flex items-center justify-between gap-3">
            <CardTitle>
              Allowed items · {accountDisplayName({
                salutation: itemsAccount.salutation,
                name: [itemsAccount.first_name, itemsAccount.middle_name, itemsAccount.last_name].filter((p) => p && p.trim()).join(" "),
                parent: itemsAccount.parent,
              })}
            </CardTitle>
            <div className="flex items-center gap-3">
              <Link href="/accounts" className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]">Close</Link>
            </div>
          </CardHeader>
          <CardBody className="space-y-4">
            <p className="text-xs text-[var(--text-muted)]">
              Tick the items this account is billed with. Leave all unticked to allow every item.
            </p>
            <AllowedItemsForm accountId={itemsAccount.id} items={allItems.filter((i) => i.source === "item").map((item) => ({ id: item.id!, name: item.name }))} defaultSelected={allowedItems.map((row) => row.item_name)} />
          </CardBody>
        </Card>
      ) : null}

{statementAccount && statementBalances ? (
 <Card data-guide="accounts-statement">
 <CardHeader className="flex items-center justify-between gap-3">
 <CardTitle>
 Statement · {accountDisplayName({
 salutation: statementAccount.salutation,
 name: [statementAccount.first_name, statementAccount.middle_name, statementAccount.last_name].filter((p) => p && p.trim()).join(" "),
 parent: statementAccount.parent,
 })}
 </CardTitle>
 <div className="flex items-center gap-3">
 {statementAccount ? <a href={`/api/print/statement?id=${statementAccount.id}`} target="_blank" className="text-xs font-medium text-[var(--color-teal)] hover:text-[var(--color-teal)]">Print / PDF</a> : null}
 <Link href="/accounts" className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]">Close</Link>
 </div>
 </CardHeader>
 <CardBody className="space-y-4">
 <div className="mb-4 grid gap-3 sm:grid-cols-3">
 <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
 <div className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
 {statementBalances.is_customer ?"Opening retainer" :"Opening credit"}
 </div>
 <div className="mt-1 text-lg font-semibold tabular-nums text-[var(--text)]">{formatMoney(Number(statementBalances.opening_balance ?? 0))}</div>
 </div>
 <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
 <div className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">Open balance</div>
 <div className="mt-1 text-lg font-semibold tabular-nums text-[var(--text)]">{formatMoney(Number(statementBalances.balance))}</div>
 </div>
 <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
 <div className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
 {statementBalances.is_customer ?"Retainer available" :"Credit available"}
 </div>
 <div className="mt-1 text-lg font-semibold tabular-nums text-[var(--text)]">
 {formatMoney(Number(statementBalances.is_customer ? statementBalances.retainer_available : statementBalances.credit_available))}
 </div>
 </div>
 </div>

 {statementRows.length === 0 ? (
 <p className="text-sm text-[var(--text-muted)]">No documents or payments for this account yet.</p>
 ) : (
 <div className="max-h-[calc(100vh-320px)] overflow-y-auto overflow-x-auto">
 <table className="w-full text-sm">
 <thead className="sticky top-0 z-10">
 <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]">
 <th className="py-2 pr-3 font-semibold">Date</th>
 <th className="py-2 pr-3 font-semibold">Entry</th>
 <th className="py-2 pr-3 text-right font-semibold">Amount</th>
 <th className="py-2 text-right font-semibold">Status</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-[var(--border)]">
 {statementRows.map((row) => (
 <tr key={`${row.entry_kind}-${row.entry_id}`}>
 <td className="whitespace-nowrap py-2 pr-3 text-[var(--text)]">{formatDate(row.entry_date)}</td>
 <td className="py-2 pr-3">
 {row.entry_kind ==="document" ? (
 <span className="font-medium text-[var(--text)]">
 {statementBalances.is_customer ?"Invoice" :"Bill"} #{row.reference}
 </span>
 ) : row.entry_kind ==="opening" ? (
 <span className="font-medium text-[var(--text)]">
 {statementBalances.is_customer ?"Opening retainer" :"Opening credit"}
 </span>
 ) : row.entry_kind ==="credit_note" ? (
 <span className="font-medium text-[var(--text)]">Credit note {row.reference}</span>
 ) : (
 <span className="font-medium text-[var(--text)]">
 {statementBalances.is_customer ?"Receipt" :"Payment"}
 {row.reference ? ` · ${row.reference}` :""}
 </span>
 )}
 <div className="text-xs text-[var(--text-muted)]">
 {row.entry_kind ==="opening"
 ?"Carried forward"
 : row.entry_kind ==="payment"
 ? paymentMethodLabel[Number(row.pay_method)] ??""
 :""}
 </div>
 </td>
 <td className="whitespace-nowrap py-2 pr-3 text-right font-medium text-[var(--text)]">
 {formatMoney(Number(row.amount))}
 </td>
 <td className="py-2 text-right text-xs text-[var(--text)]">
 {row.entry_kind ==="document" || row.entry_kind ==="credit_note" ? (
 <>
 {row.paid ?"Paid" : `Open ${formatMoney(Number(row.doc_balance))}`}
 </>
 ) : row.entry_kind ==="opening" ? (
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

 <Card className="h-fit" data-guide="accounts-form">
 <CardHeader>
 <CardTitle>{editing ?"Edit account" :"New account"}</CardTitle>
 </CardHeader>
 <CardBody>
 <AccountForm
 key={editing?.id ??"new"}
 account={editing}
 groups={accountGroups}
 nextCodes={nextCodes}
 existingAccounts={allAccountRows.map((row) => ({
 id: row.id,
 code: row.code,
 phone: row.phone,
 mobile: row.mobile,
 email: row.email,
 }))}
 />
 </CardBody>
 </Card>
 </SplitWorkspace>
 </div>
 );
}
