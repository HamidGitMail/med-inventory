import Link from "next/link";
import { Percent, Pencil, Plus, Search, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { StatefulForm } from "@/components/ui/stateful-form";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Flash } from "@/components/ui/flash";
import { Field, Input } from "@/components/ui/form-controls";
import { SplitWorkspace } from "@/components/ui/split-workspace";
import { requireSession } from "@/lib/auth";
import { getItem, listGroups, listItemDefaults, listItems } from "@/lib/procedures";
import { formatDate } from "@/lib/utils";

import { ItemHistoryDialog } from "@/components/ui/item-history-dialog";

import { deleteItem, deleteItemDefault, loadItemHistory, saveItemDefault } from "./actions";
import { ItemForm } from "./item-form";

export default async function ItemsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; edit?: string; defaults?: string; flash?: string; error?: string }>;
}) {
  const session = await requireSession();
  const { q = "", edit, defaults, flash, error } = await searchParams;

  const [items, groups, editingItem, defaultsItem, defaultRows] = await Promise.all([
    listItems(session.shopId, q),
    listGroups(session.shopId),
    edit ? getItem(session.shopId, edit) : Promise.resolve(null),
    defaults ? getItem(session.shopId, defaults) : Promise.resolve(null),
    defaults ? listItemDefaults(session.shopId) : Promise.resolve([]),
  ]);
  const defaultsForItem = defaultRows.filter((row) => row.item_id === defaults);

  const itemGroups = groups
    .filter((group) => group.domain === "ITEM")
    .map((group) => ({ id: group.id, name: group.name }));

  const editing = editingItem
    ? {
        id: editingItem.id,
        name: editingItem.name,
        pack: editingItem.pack,
        location: editingItem.location,
        manufacturer: editingItem.manufacturer,
        description: editingItem.description,
        groupId: editingItem.group_id,
        barcode: editingItem.barcode,
        reorderLevel: editingItem.reorder_level === null ? null : Number(editingItem.reorder_level),
      }
    : null;

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Items
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {items.length} item{items.length === 1 ? "" : "s"} in your catalogue
            {q ? ` matching “${q}”` : ""}.
          </p>
        </div>
      </div>

      <Flash message={flash} />
      {error ? <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p> : null}

      {edit && !editing ? (
        <p className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          That item could not be found. Pick another from the list below.
        </p>
      ) : null}

      <SplitWorkspace
        toolbar={
          <form method="get" className="relative w-full sm:w-72">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <Input
              name="q"
              defaultValue={q}
              placeholder="Search name, group, maker…"
              className="pl-9"
            />
          </form>
        }
        actions={
          <Link href="/items" className={buttonClasses("primary")}>
            <Plus size={16} />
            New item
          </Link>
        }
      >
        <Card className="overflow-hidden">

          {items.length === 0 ? (
            <CardBody>
              <div className="rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-700">
                  {q ? "No items match your search." : "No items yet."}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {q
                    ? "Try a different search, or clear the search box."
                    : "Add your first item using the form on the right."}
                </p>
              </div>
            </CardBody>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                    <th className="px-5 py-3 font-semibold">Item</th>
                    <th className="px-3 py-3 font-semibold">Pack</th>
                    <th className="px-3 py-3 font-semibold">Group</th>
                    <th className="px-3 py-3 font-semibold">Location</th>
                    <th className="px-3 py-3 font-semibold">Updated</th>
                    <th className="px-5 py-3 text-right font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <Link
                          href={`/items?edit=${item.id}`}
                          className="font-medium text-slate-900 hover:text-emerald-700"
                        >
                          {item.name}
                        </Link>
                        {item.manufacturer ? (
                          <p className="text-xs text-slate-500">
                            {item.manufacturer}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-slate-600">
                        {item.pack ?? "—"}
                      </td>
                      <td className="px-3 py-3">
                        {item.group_name ? (
                          <Badge tone="sky">{item.group_name}</Badge>
                        ) : (
                          <span className="text-slate-400">Ungrouped</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-slate-600">
                        {item.location ?? "—"}
                      </td>
                      <td className="px-3 py-3 text-slate-500">
                        {formatDate(item.updated_at)}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <ItemHistoryDialog
                            itemName={item.name}
                            load={loadItemHistory}
                          />
                          <Link
                            href={`/items?defaults=${item.id}`}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            aria-label={`Default prices for ${item.name}`}
                          >
                            <Percent size={15} />
                          </Link>
                          <Link
                            href={`/items?edit=${item.id}`}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            aria-label={`Edit ${item.name}`}
                          >
                            <Pencil size={15} />
                          </Link>
                          <form action={deleteItem.bind(null, item.id)}>
                            <ConfirmSubmit
                              message={`Delete “${item.name}”? This cannot be undone.`}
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

        <div className="space-y-6">
        {defaultsItem ? (
          <Card className="overflow-hidden">
            <CardHeader className="flex items-center justify-between gap-3">
              <CardTitle>Default prices &amp; taxes · {defaultsItem.name}</CardTitle>
              <Link href="/items" className="text-xs font-medium text-slate-500 hover:text-slate-900">Close</Link>
            </CardHeader>
            <CardBody className="space-y-5">
              {defaultsForItem.length === 0 ? (
                <p className="text-sm text-slate-500">No defaults yet. Add one below.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-left uppercase tracking-wider text-slate-500">
                        <th className="py-2 pr-3 font-semibold">Batch</th>
                        <th className="py-2 pr-3 text-right font-semibold">Rate</th>
                        <th className="py-2 pr-3 text-right font-semibold">MRP</th>
                        <th className="py-2 pr-3 text-right font-semibold">Bill disc %</th>
                        <th className="py-2 pr-3 text-right font-semibold">Bill GST %</th>
                        <th className="py-2 pr-3 text-right font-semibold">Inv disc %</th>
                        <th className="py-2 pr-3 text-right font-semibold">Inv markup %</th>
                        <th className="py-2 text-right font-semibold"><span className="sr-only">Actions</span></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {defaultsForItem.map((row) => (
                        <tr key={row.id}>
                          <td className="py-2 pr-3 text-slate-700">{row.batch ?? "All batches"}</td>
                          <td className="py-2 pr-3 text-right">{row.default_rate == null ? "—" : Number(row.default_rate)}</td>
                          <td className="py-2 pr-3 text-right">{row.default_mrp == null ? "—" : Number(row.default_mrp)}</td>
                          <td className="py-2 pr-3 text-right">{row.bill_discount == null ? "—" : Number(row.bill_discount)}</td>
                          <td className="py-2 pr-3 text-right">{row.bill_vat == null ? "—" : Number(row.bill_vat)}</td>
                          <td className="py-2 pr-3 text-right">{row.invoice_discount == null ? "—" : Number(row.invoice_discount)}</td>
                          <td className="py-2 pr-3 text-right">{row.invoice_markup == null ? "—" : Number(row.invoice_markup)}</td>
                          <td className="py-2 text-right">
                            <form action={deleteItemDefault.bind(null, defaultsItem.id, row.id)}>
                              <ConfirmSubmit message="Delete these defaults?" className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600">
                                <Trash2 size={14} />
                              </ConfirmSubmit>
                            </form>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <StatefulForm action={saveItemDefault} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="itemId" value={defaultsItem.id} />
                <Field label="Batch" htmlFor="batch">
                  <Input id="batch" name="batch" placeholder="Blank = all batches" />
                </Field>
                <Field label="Default rate" htmlFor="defaultRate">
                  <Input id="defaultRate" name="defaultRate" type="number" step="0.01" min="0" />
                </Field>
                <Field label="Default MRP" htmlFor="defaultMrp">
                  <Input id="defaultMrp" name="defaultMrp" type="number" step="0.01" min="0" />
                </Field>
                <Field label="Bill discount %" htmlFor="billDiscount">
                  <Input id="billDiscount" name="billDiscount" type="number" step="0.01" min="0" />
                </Field>
                <Field label="Bill GST %" htmlFor="billVat">
                  <Input id="billVat" name="billVat" type="number" step="0.01" min="0" />
                </Field>
                <Field label="Invoice discount %" htmlFor="invoiceDiscount">
                  <Input id="invoiceDiscount" name="invoiceDiscount" type="number" step="0.01" min="0" />
                </Field>
                <Field label="Invoice markup % (applied as GST)" htmlFor="invoiceMarkup">
                  <Input id="invoiceMarkup" name="invoiceMarkup" type="number" step="0.01" min="0" />
                </Field>
                <div className="sm:col-span-2 flex items-center justify-between gap-3">
                  <p className="text-xs text-slate-500">
                    Saving the same batch again updates it. Empty values fall back to the global settings.
                  </p>
                  <button type="submit" className={buttonClasses("primary")}>Save defaults</button>
                </div>
              </StatefulForm>
            </CardBody>
          </Card>
        ) : null}

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>{editing ? "Edit item" : "New item"}</CardTitle>
          </CardHeader>
          <CardBody>
            <ItemForm
              key={editing?.id ?? "new"}
              item={editing}
              groups={itemGroups}
            />
          </CardBody>
        </Card>
        </div>
      </SplitWorkspace>
    </div>
  );
}
