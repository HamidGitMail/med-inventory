import Link from"next/link";
import { Percent, Pencil, Plus, Search, Trash2 } from"lucide-react";

import { Badge } from"@/components/ui/badge";
import { buttonClasses } from"@/components/ui/button";
import { ExportMenu } from"@/components/ui/export-menu";
import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { ItemDefaultForm } from "./item-default-form";
import { ConfirmSubmit } from"@/components/ui/confirm-submit";
import { Flash } from"@/components/ui/flash";
import { Field, Input } from"@/components/ui/form-controls";
import { ScrollableTable } from"@/components/ui/scrollable-table";
import { SplitWorkspace } from"@/components/ui/split-workspace";
import { labelDefaults, type LabelMap } from"@/components/labels-context";
import { requireSession } from"@/lib/auth";
import { getItem, getLabelMap, listGroups, listItemDefaults, listItems } from"@/lib/procedures";
import { formatDateTime } from"@/lib/utils";
import { GroupFilter } from"@/components/ui/group-filter";

export const instant = false;

import { ItemHistoryDialog } from"@/components/ui/item-history-dialog";

import { deleteItem, deleteItemDefault, loadItemHistory, saveItemDefault } from"./actions";
import { ItemForm } from"./item-form";

export default async function ItemsPage({
 searchParams,
}: {
 searchParams: Promise<{ q?: string; edit?: string; med?: string; defaults?: string; flash?: string; error?: string; group?: string; mine?: string }>;
}) {
 const session = await requireSession();
 const { q ="", edit, med, defaults, flash, error, group: activeGroup = "", mine } = await searchParams;
 const myOnly = mine === "1";

 const [allItems, catalogItems, groups, editingItem, defaultsItem, defaultRows, rawLabels] = await Promise.all([
 listItems(session.shopId, q),
 listItems(session.shopId, ""),
 listGroups(session.shopId),
 edit ? getItem(session.shopId, edit) : Promise.resolve(null),
 defaults ? getItem(session.shopId, defaults) : Promise.resolve(null),
 defaults ? listItemDefaults(session.shopId) : Promise.resolve([]),
 getLabelMap(session.shopId),
 ]);
 const allDisplayItems = myOnly
 ? allItems.filter((i) => i.source === "item")
 : allItems.filter((i) => i.source === "item" || i.source === "medicine");
 const items = activeGroup
 ? allDisplayItems.filter((i) => i.group_id === activeGroup)
 : allDisplayItems;
 const cl = { ...labelDefaults, ...rawLabels } as LabelMap;
 const defaultsForItem = defaultRows.filter((row) => row.item_id === defaults);

 const itemGroups = groups
 .filter((group) => group.domain ==="ITEM")
 .map((group) => ({ id: group.id, name: group.name }));

 const medRow = med ? catalogItems.find((i) => i.source === "medicine" && String(i.medicine_id) === med)
 ?? allItems.find((i) => i.source === "medicine" && String(i.medicine_id) === med) : null;

 const editing = editingItem
 ? {
 id: editingItem.id!,
 name: editingItem.name,
 pack: editingItem.pack,
 location: editingItem.location,
 manufacturer: editingItem.manufacturer,
 description: editingItem.description,
 groupIds: editingItem.group_ids ?? (editingItem.group_id ? [editingItem.group_id] : []),
 barcode: editingItem.barcode,
 reorderLevel: editingItem.reorder_level === null ? null : Number(editingItem.reorder_level),
 nameLocked: false,
 }
 : medRow
 ? {
 id: "",
 name: medRow.name,
 pack: medRow.pack,
 location: null as string | null,
 manufacturer: medRow.manufacturer,
 description: null as string | null,
 groupIds: medRow.group_id ? [medRow.group_id] : [],
 barcode: null as string | null,
 reorderLevel: null as number | null,
 nameLocked: true,
 medicineId: medRow.medicine_id,
 }
 : null;

 return (
 <div className="">
 <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
 <div>
 <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">
 {cl.ITEM}s
 </h1>
 <p className="mt-1 text-sm text-[var(--text-muted)]">
 {items.length} {cl.ITEM.toLowerCase()}{items.length === 1 ?"" :"s"} in your catalogue
 {q ? ` matching "${q}"` :""}.
 </p>
 </div>
 </div>

 <Flash message={flash} />
 {error ? <p role="alert" className="mb-5 rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p> : null}

 {edit && !editing ? (
 <p className="mb-5 rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
 That item could not be found. Pick another from the list below.
 </p>
 ) : null}

 <SplitWorkspace
 toolbar={
 <div className="flex flex-wrap items-center gap-2">
 <form method="get" className="relative w-full sm:w-72" data-guide="items-search">
 <Search
 size={15}
 className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
 />
 {activeGroup ? <input type="hidden" name="group" value={activeGroup} /> : null}
 {myOnly ? <input type="hidden" name="mine" value="1" /> : null}
 <Input
 name="q"
 defaultValue={q}
 placeholder="Search name, group, maker…"
 className="pl-9"
 />
 </form>
 <GroupFilter groups={itemGroups} activeGroup={activeGroup} basePath="/items" preserveParams={["q", ...(myOnly ? ["mine"] : [])]} />
 <Link
 href={myOnly ? `/items${q ? `?q=${encodeURIComponent(q)}` : ""}${activeGroup ? `${q ? "&" : "?"}group=${activeGroup}` : ""}` : `/items?mine=1${q ? `&q=${encodeURIComponent(q)}` : ""}${activeGroup ? `&group=${activeGroup}` : ""}`}
 className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors ${myOnly ? "bg-[var(--color-teal)] text-white" : "bg-[var(--surface-alt)] text-[var(--text-muted)] hover:text-[var(--text)]"}`}
 >
 My items
 </Link>
 </div>
 }
 actions={
 <div className="flex items-center gap-2" data-guide="items-actions">
 <ExportMenu view="items" />
 <Link href="/items" className={buttonClasses("primary")}>
 <Plus size={16} />
 New {cl.ITEM.toLowerCase()}
 </Link>
 </div>
 }
 >
 <ScrollableTable
 head={
 <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]">
 <th className="px-5 py-3 font-semibold">{cl.ITEM}</th>
 <th className="px-3 py-3 font-semibold hidden md:table-cell">Pack</th>
 <th className="px-3 py-3 font-semibold hidden md:table-cell">Group</th>
 <th className="px-3 py-3 font-semibold hidden md:table-cell">Location</th>
 <th className="px-3 py-3 font-semibold hidden md:table-cell">Updated</th>
 <th className="px-5 py-3 text-right font-semibold">Actions</th>
 </tr>
 }
 total={items.length}
 empty={
 <div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] px-6 py-12 text-center">
 <p className="text-sm font-medium text-[var(--text)]">
 {q ? `No ${cl.ITEM.toLowerCase()}s match your search.` : `No ${cl.ITEM.toLowerCase()}s yet.`}
 </p>
 <p className="mt-1 text-sm text-[var(--text-muted)]">
 {q
 ?"Try a different search, or clear the search box."
 :"Add your first item using the form on the right."}
 </p>
 </div>
 }
 className="overflow-hidden"
 data-guide="items-table"
 >
 {items.map((item) => {
 const isMed = item.source === "medicine";
 const mineParam = myOnly ? "&mine=1" : "";
 const editHref = isMed ? `/items?med=${item.medicine_id}${mineParam}` : `/items?edit=${item.id}${mineParam}`;
 return (
 <tr key={isMed ? `med:${item.medicine_id}` : item.id} className="hover:bg-[var(--surface)]">
 <td className="px-5 py-3">
 <Link
 href={editHref}
 className="font-medium text-[var(--text)] hover:text-[var(--color-teal)]"
 >
 {item.name}
 </Link>
 <div className="flex items-center gap-2">
 {item.manufacturer ? (
 <span className="text-xs text-[var(--text-muted)]">
 {item.manufacturer}
 </span>
 ) : null}
 {isMed ? <Badge tone="amber">Catalog</Badge> : null}
 </div>
 </td>
 <td className="px-3 py-3 text-[var(--text)] hidden md:table-cell">
 {item.pack ??"—"}
 </td>
 <td className="px-3 py-3 hidden md:table-cell">
 {item.group_names ? (
 <div className="flex flex-wrap gap-1">
 {item.group_names.split(", ").map((gn) => (
 <Badge key={gn} tone="sky">{gn}</Badge>
 ))}
 </div>
 ) : (
 <span className="text-[var(--text-muted)]">Ungrouped</span>
 )}
 </td>
 <td className="px-3 py-3 text-[var(--text)] hidden md:table-cell">
 {item.location ??"—"}
 </td>
 <td className="px-3 py-3 text-[var(--text-muted)] hidden md:table-cell">
 {formatDateTime(item.updated_at)}
 </td>
 <td className="px-5 py-3">
 <div className="flex items-center justify-end gap-1">
 {!isMed ? (
 <>
 <ItemHistoryDialog
 itemName={item.name}
 load={loadItemHistory}
 />
 <Link
 href={`/items?defaults=${item.id}${mineParam}`}
 className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
 aria-label={`Default prices for ${item.name}`}
 >
 <Percent size={15} />
 </Link>
 </>
 ) : null}
 <Link
 href={editHref}
 className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
 aria-label={`Edit ${item.name}`}
 >
 <Pencil size={15} />
 </Link>
 {!isMed ? (
 <form action={deleteItem.bind(null, item.id)}>
 <ConfirmSubmit
 ariaLabel={`Delete ${item.name}`}
 message={`Delete "${item.name}"? This cannot be undone.`}
 className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600"
 >
 <Trash2 size={15} />
 </ConfirmSubmit>
 </form>
 ) : null}
 </div>
 </td>
 </tr>
 );
 })}
 </ScrollableTable>

 <div className="space-y-6">
 {defaultsItem ? (
 <Card className="overflow-hidden" data-guide="items-defaults">
 <CardHeader className="flex items-center justify-between gap-3">
 <CardTitle>Default prices &amp; taxes · {defaultsItem.name}</CardTitle>
 <Link href="/items" className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]">Close</Link>
 </CardHeader>
 <CardBody className="space-y-5">
 {defaultsForItem.length === 0 ? (
 <p className="text-sm text-[var(--text-muted)]">No defaults yet. Add one below.</p>
 ) : (
 <div className="max-h-[calc(100vh-320px)] overflow-y-auto overflow-x-auto">
 <table className="w-full text-xs">
 <thead className="sticky top-0 z-10">
 <tr className="border-b border-[var(--border)] text-left uppercase tracking-wider text-[var(--text-muted)]">
 <th className="py-2 pr-3 font-semibold">{cl.CODE}</th>
 <th className="py-2 pr-3 text-right font-semibold">Rate</th>
 <th className="py-2 pr-3 text-right font-semibold">MRP</th>
 <th className="py-2 pr-3 text-right font-semibold">Bill disc %</th>
 <th className="py-2 pr-3 text-right font-semibold">Bill GST %</th>
 <th className="py-2 pr-3 text-right font-semibold">Inv disc %</th>
 <th className="py-2 pr-3 text-right font-semibold">Inv {cl.MARKUP.toLowerCase()} %</th>
 <th className="py-2 text-right font-semibold"><span className="sr-only">Actions</span></th>
 </tr>
 </thead>
 <tbody className="divide-y divide-[var(--border)]">
 {defaultsForItem.map((row) => (
 <tr key={row.id}>
 <td className="py-2 pr-3 text-[var(--text)]">{row.batch ??"All batches"}</td>
 <td className="py-2 pr-3 text-right">{row.default_rate == null ?"—" : Number(row.default_rate)}</td>
 <td className="py-2 pr-3 text-right">{row.default_mrp == null ?"—" : Number(row.default_mrp)}</td>
 <td className="py-2 pr-3 text-right">{row.bill_discount == null ?"—" : Number(row.bill_discount)}</td>
 <td className="py-2 pr-3 text-right">{row.bill_vat == null ?"—" : Number(row.bill_vat)}</td>
 <td className="py-2 pr-3 text-right">{row.invoice_discount == null ?"—" : Number(row.invoice_discount)}</td>
 <td className="py-2 pr-3 text-right">{row.invoice_markup == null ?"—" : Number(row.invoice_markup)}</td>
 <td className="py-2 text-right">
 <form action={deleteItemDefault.bind(null, defaultsItem.id!, row.id)}>
 <ConfirmSubmit message="Delete these defaults?" className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600">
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

 <ItemDefaultForm itemId={defaultsItem.id!} />
 </CardBody>
 </Card>
 ) : null}

 <Card className="h-fit" data-guide="items-form">
 <CardHeader>
 <CardTitle>{editing?.nameLocked ? `Add from catalog` : editing ? `Edit ${cl.ITEM.toLowerCase()}` : `New ${cl.ITEM.toLowerCase()}`}</CardTitle>
 </CardHeader>
 <CardBody>
 <ItemForm
 key={editing?.id || (med ? `med:${med}` : "new")}
 item={editing}
 groups={itemGroups}
 existingItems={catalogItems.filter((r) => r.source === "item").map((row) => ({ id: row.id!, name: row.name, barcode: row.barcode }))}
 />
 </CardBody>
 </Card>
 </div>
 </SplitWorkspace>
 </div>
 );
}
