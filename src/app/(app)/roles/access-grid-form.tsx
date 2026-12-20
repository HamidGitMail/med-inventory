"use client";

import { useActionState } from "react";
import { Save } from "lucide-react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { AppForm, bindCheck, useServerForm } from "@/components/ui/app-form";
import type { SimpleFormState } from "@/lib/form-state";
import { saveAccessGridAction } from "./actions";

type AccessModule = { id: string; name: string; display_name: string };
type AccessRow = { module_name: string; access: number };

const schema = yup.object({
  roleId: yup.string().required(),
});

const PERMISSIONS = [["r__", 1], ["w__", 2], ["d__", 4]] as const;
const HEADERS = ["Read", "Write", "Delete"] as const;

export function AccessGridForm({
  roleId,
  shopId,
  modules,
  access,
}: {
  roleId: string;
  shopId: string;
  modules: AccessModule[];
  access: AccessRow[];
}) {
  const [state, formAction] = useActionState<SimpleFormState, FormData>(saveAccessGridAction, { status: "idle" });
  const accessMap = new Map(access.map((row) => [row.module_name, row.access]));

  const initialValues: Record<string, string | boolean> = { roleId };
  for (const mod of modules) {
    const bits = accessMap.get(mod.name) ?? 0;
    initialValues[`m__${mod.name}`] = "1";
    initialValues[`r__${mod.name}`] = (bits & 1) === 1;
    initialValues[`w__${mod.name}`] = (bits & 2) === 2;
    initialValues[`d__${mod.name}`] = (bits & 4) === 4;
  }

  const form = useServerForm<Record<string, string | boolean>>({
    initialValues,
    validationSchema: schema,
    action: formAction,
    state,
    toFormData: (values) => {
      const fd = new FormData();
      fd.append("roleId", String(values.roleId));
      fd.append("shopId", shopId);
      for (const mod of modules) {
        fd.append(`m__${mod.name}`, "1");
        for (const [prefix] of PERMISSIONS) {
          if (values[`${prefix}${mod.name}`]) fd.append(`${prefix}${mod.name}`, "on");
        }
      }
      return fd;
    },
  });

  return (
    <AppForm form={form} className="space-y-4" data-guide="roles-access-grid">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-xs font-semibold text-[var(--text-muted)]">
              <th className="px-3 py-2">Module</th>
              {HEADERS.map((header) => (
                <th key={header} className="px-3 py-2 text-center">{header}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {modules.map((mod) => (
              <tr key={mod.id}>
                <td className="px-3 py-2 font-medium text-[var(--text)]">{mod.display_name}</td>
                {PERMISSIONS.map(([prefix]) => (
                  <td key={prefix} className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      {...bindCheck(form, `${prefix}${mod.name}`)}
                      className="rounded border-[var(--border)]"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {state.status === "error" && state.message ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p>
      ) : null}
      <div>
        <Button type="submit" disabled={form.isSubmitting || !form.isValid}>
          <Save size={16} /> {form.isSubmitting ? "Saving..." : "Save permissions"}
        </Button>
      </div>
    </AppForm>
  );
}
