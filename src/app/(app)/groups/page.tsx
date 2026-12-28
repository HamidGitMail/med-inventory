import Link from"next/link";
import { Lock, Pencil, Plus, Trash2 } from"lucide-react";

import { Badge, domainTone } from"@/components/ui/badge";
import { buttonClasses } from"@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { InfiniteScrollArea } from"@/components/ui/scrollable-table";
import { ConfirmSubmit } from"@/components/ui/confirm-submit";
import { Flash } from"@/components/ui/flash";
import { SplitWorkspace } from"@/components/ui/split-workspace";
import { requireSession } from"@/lib/auth";
import { getGroup, listGroups } from"@/lib/procedures";

import { deleteGroup } from"./actions";
import { domainLabels, GroupForm } from"./group-form";
import { GroupFilters } from"./group-filters";

export const instant = false;

export default async function GroupsPage({
 searchParams,
}: {
 searchParams: Promise<{ edit?: string; flash?: string; q?: string; domain?: string }>;
}) {
 const session = await requireSession();
 const { edit, flash, q = "", domain = "" } = await searchParams;

 const [groups, editing] = await Promise.all([
 listGroups(session.shopId, q, domain),
 edit ? getGroup(session.shopId, edit) : Promise.resolve(null),
 ]);

 return (
 <div className="">
 <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
 <div>
 <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">
 Groups
 </h1>
 <p className="mt-1 text-sm text-[var(--text-muted)]">
 Group items, customers and distributors the same way the old app did.
 </p>
 </div>
 </div>

 <Flash message={flash} />

 {edit && !editing ? (
 <p className="mb-5 rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
 That group could not be found. Pick another from the list below.
 </p>
 ) : null}

 <SplitWorkspace
 actions={
 <Link href="/groups" className={buttonClasses("primary")} data-guide="groups-actions">
 <Plus size={16} />
 New group
 </Link>
 }
 >
 <div>
 <GroupFilters q={q} domain={domain} />
 <Card className="overflow-hidden" data-guide="groups-list">

 {groups.length === 0 ? (
 <CardBody>
 <div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] px-6 py-12 text-center">
 <p className="text-sm font-medium text-[var(--text)]">
 No groups yet.
 </p>
 <p className="mt-1 text-sm text-[var(--text-muted)]">
 Create your first group using the form on the right.
 </p>
 </div>
 </CardBody>
 ) : (
 <InfiniteScrollArea total={groups.length} className="divide-y divide-[var(--border)]">
 {groups.map((group) => {
 const memberCount =
 group.domain ==="ITEM"
 ? group.item_count
 : group.account_count;

 return (
 <div
 key={group.id}
 className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-[var(--surface)]"
 >
 <div className="min-w-0">
 <div className="flex items-center gap-2">
 <Link
 href={`/groups?edit=${group.id}`}
 className="truncate font-medium text-[var(--text)] hover:text-[var(--color-teal)]"
 >
 {group.name}
 </Link>
 <Badge tone={domainTone[group.domain] ??"slate"}>
 {domainLabels[group.domain] ?? group.domain}
 </Badge>
 </div>
 <p className="mt-0.5 text-xs text-[var(--text-muted)]">
 {memberCount} member{memberCount === 1 ?"" :"s"}
 {group.description ? ` · ${group.description}` :""}
 </p>
 </div>

 <div className="flex items-center gap-1">
 {group.is_system ? (
 <span className="rounded-md p-1.5 text-[var(--text-muted)]" title="System group"><Lock size={15} /></span>
 ) : (<>
 <Link
 href={`/groups?edit=${group.id}`}
 className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
 aria-label={`Edit ${group.name}`}
 >
 <Pencil size={15} />
 </Link>
 <form action={deleteGroup.bind(null, group.id)}>
 <ConfirmSubmit
 ariaLabel={`Delete ${group.name}`}
 message={`Delete the group "${group.name}"? Members will become ungrouped.`}
 className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600"
 >
 <Trash2 size={15} />
 </ConfirmSubmit>
 </form>
 </>)}
 </div>
 </div>
 );
 })}
 </InfiniteScrollArea>
 )}
 </Card>
 </div>

 <Card className="h-fit" data-guide="groups-form">
 <CardHeader>
 <CardTitle>{editing ?"Edit group" :"New group"}</CardTitle>
 </CardHeader>
 <CardBody>
 <GroupForm key={editing?.id ??"new"} group={editing} />
 </CardBody>
 </Card>
 </SplitWorkspace>
 </div>
 );
}
