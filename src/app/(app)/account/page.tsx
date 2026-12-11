import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Flash } from "@/components/ui/flash";
import { Field, Input } from "@/components/ui/form-controls";
import { StatefulForm } from "@/components/ui/stateful-form";
import { requireSession } from "@/lib/auth";

import { changeMyPassword } from "./actions";

export const instant = false;

const roleLabels: Record<string, string> = {
  OWNER: "Owner",
  STAFF: "Staff",
  SUPER_ADMIN: "Super admin",
};

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ flash?: string }>;
}) {
  const session = await requireSession();
  const { flash } = await searchParams;

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">My account</h1>
        <p className="mt-1 text-sm text-slate-500">Your sign-in details and password.</p>
      </div>

      <Flash message={flash} />

      <Card>
        <CardHeader>
          <CardTitle>Signed in as</CardTitle>
        </CardHeader>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Login name</p>
            <p className="mt-1 text-sm font-medium text-slate-900">{session.loginName}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Role</p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {roleLabels[session.role] ?? session.role}
            </p>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <p className="mt-1 text-sm text-slate-500">
            Confirm your current password, then choose a new one of at least 8 characters.
          </p>
        </CardHeader>
        <CardBody>
          <StatefulForm action={changeMyPassword} className="space-y-4">
            <Field label="Current password" htmlFor="currentPassword">
              <Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required />
            </Field>
            <Field label="New password" htmlFor="newPassword">
              <Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={8} required />
            </Field>
            <Field label="Confirm new password" htmlFor="confirmPassword">
              <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required />
            </Field>
            <Button type="submit">Change password</Button>
          </StatefulForm>
        </CardBody>
      </Card>
    </div>
  );
}
