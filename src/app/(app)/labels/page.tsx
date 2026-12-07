import Link from "next/link";
import { Pencil, Plus, Tag, Trash2, X } from "lucide-react";

import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Flash } from "@/components/ui/flash";
import { Field, Input } from "@/components/ui/form-controls";
import { SplitWorkspace } from "@/components/ui/split-workspace";
import { requireSession } from "@/lib/auth";
import { listCustomLabels } from "@/lib/procedures";
import { deleteLabelAction, saveLabelAction } from "./actions";

export const instant = false;

export default async function LabelsPage({ searchParams }: { searchParams: Promise<{ edit?: string; flash?: string; error?: string }> }) {
  const session = await requireSession();
  const { edit, flash, error } = await searchParams;
  const labels = await listCustomLabels(session.shopId);
  const editing = edit ? labels.find((l) => l.id === edit) ?? null : null;
  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6"><h1 className="text-2xl font-semibold tracking-tight text-slate-900">Custom labels</h1><p className="mt-1 text-sm text-slate-500">Rename UI labels/terms for your shop (legacy custom labels).</p></div>
      <Flash message={flash} />
      {error ? <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p> : null}
      <SplitWorkspace gridClassName="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]" actions={<Link href="/labels" className={buttonClasses("primary")}><Plus size={16} />New label</Link>}>
        <Card className="overflow-hidden">
          {labels.length === 0 ? <CardBody><div className="rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center"><span className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-400"><Tag size={18} /></span><p className="text-sm font-medium text-slate-700">No custom labels yet.</p></div></CardBody> : (
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500"><th className="px-5 py-3 font-semibold">Key</th><th className="px-3 py-3 font-semibold">Value</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{labels.map((l) => (
              <tr key={l.id} className="hover:bg-slate-50/70"><td className="px-5 py-3 font-medium text-slate-900">{l.label_key}</td><td className="px-3 py-3 text-slate-700">{l.label_value ?? "—"}</td><td className="px-5 py-3"><div className="flex items-center justify-end gap-1"><Link href={`/labels?edit=${l.id}`} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label="Edit"><Pencil size={15} /></Link><form action={deleteLabelAction.bind(null, l.id)}><ConfirmSubmit message="Delete this label?" className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></ConfirmSubmit></form></div></td></tr>
            ))}</tbody></table></div>
          )}
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-3"><div><CardTitle>{editing ? "Edit label" : "New label"}</CardTitle><p className="mt-0.5 text-xs text-slate-500">Key is the internal label name; value is what to display.</p></div>{editing ? <Link href="/labels" className="text-sm font-medium text-slate-500 hover:text-slate-800"><span className="inline-flex items-center gap-1"><X size={14}/>Cancel</span></Link> : null}</CardHeader>
          <CardBody>
            <form action={saveLabelAction} className="space-y-4">
              {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
              <Field label="Label key" htmlFor="key"><Input id="key" name="key" defaultValue={editing?.label_key ?? ""} required /></Field>
              <Field label="Label value" htmlFor="value"><Input id="value" name="value" defaultValue={editing?.label_value ?? ""} /></Field>
              <div className="flex items-center gap-2"><button type="submit" className={buttonClasses("primary")}>Save label</button><Link href="/labels" className={buttonClasses("secondary")}>Cancel</Link></div>
            </form>
          </CardBody>
        </Card>
      </SplitWorkspace>
    </div>
  );
}
