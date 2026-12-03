import Link from "next/link";
import { Pencil, Plus, Trash2 } from "lucide-react";

import { Badge, domainTone } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Flash } from "@/components/ui/flash";
import { SplitWorkspace } from "@/components/ui/split-workspace";
import { requireSession } from "@/lib/auth";
import { getGroup, listGroups } from "@/lib/procedures";

import { deleteGroup } from "./actions";
import { domainLabels, GroupForm } from "./group-form";

export default async function GroupsPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; flash?: string }>;
}) {
  const session = await requireSession();
  const { edit, flash } = await searchParams;

  const [groups, editing] = await Promise.all([
    listGroups(session.shopId),
    edit ? getGroup(session.shopId, edit) : Promise.resolve(null),
  ]);

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Groups
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Group items, customers and distributors the same way the old app did.
          </p>
        </div>
        <Link href="/groups" className={buttonClasses("primary")}>
          <Plus size={16} />
          New group
        </Link>
      </div>

      <Flash message={flash} />

      {edit && !editing ? (
        <p className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          That group could not be found. Pick another from the list below.
        </p>
      ) : null}

      <SplitWorkspace>
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>All groups</CardTitle>
          </CardHeader>

          {groups.length === 0 ? (
            <CardBody>
              <div className="rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No groups yet.
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Create your first group using the form on the right.
                </p>
              </div>
            </CardBody>
          ) : (
            <div className="divide-y divide-slate-100">
              {groups.map((group) => {
                const memberCount =
                  group.domain === "ITEM"
                    ? group.item_count
                    : group.account_count;

                return (
                  <div
                    key={group.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/groups?edit=${group.id}`}
                          className="truncate font-medium text-slate-900 hover:text-emerald-700"
                        >
                          {group.name}
                        </Link>
                        <Badge tone={domainTone[group.domain] ?? "slate"}>
                          {domainLabels[group.domain] ?? group.domain}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {memberCount} member{memberCount === 1 ? "" : "s"}
                        {group.description ? ` · ${group.description}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <Link
                        href={`/groups?edit=${group.id}`}
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        aria-label={`Edit ${group.name}`}
                      >
                        <Pencil size={15} />
                      </Link>
                      <form action={deleteGroup.bind(null, group.id)}>
                        <ConfirmSubmit
                          message={`Delete the group “${group.name}”? Members will become ungrouped.`}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 size={15} />
                        </ConfirmSubmit>
                      </form>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>{editing ? "Edit group" : "New group"}</CardTitle>
          </CardHeader>
          <CardBody>
            <GroupForm key={editing?.id ?? "new"} group={editing} />
          </CardBody>
        </Card>
      </SplitWorkspace>
    </div>
  );
}
