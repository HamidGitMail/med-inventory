import Link from "next/link";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Flash } from "@/components/ui/flash";
import { Input } from "@/components/ui/form-controls";
import { SplitWorkspace } from "@/components/ui/split-workspace";
import { requireSession } from "@/lib/auth";
import { getItem, listGroups, listItems } from "@/lib/procedures";
import { formatDate } from "@/lib/utils";

import { deleteItem } from "./actions";
import { ItemForm } from "./item-form";

export default async function ItemsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; edit?: string; flash?: string }>;
}) {
  const session = await requireSession();
  const { q = "", edit, flash } = await searchParams;

  const [items, groups, editingItem] = await Promise.all([
    listItems(session.shopId, q),
    listGroups(session.shopId),
    edit ? getItem(session.shopId, edit) : Promise.resolve(null),
  ]);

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
        <Link href="/items" className={buttonClasses("primary")}>
          <Plus size={16} />
          New item
        </Link>
      </div>

      <Flash message={flash} />

      {edit && !editing ? (
        <p className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          That item could not be found. Pick another from the list below.
        </p>
      ) : null}

      <SplitWorkspace>
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Item list</CardTitle>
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
          </CardHeader>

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
                  <tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-wider text-slate-500">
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
      </SplitWorkspace>
    </div>
  );
}
