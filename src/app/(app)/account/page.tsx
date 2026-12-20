import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Flash } from "@/components/ui/flash";
import { requireSession } from "@/lib/auth";
import { getUserStatus } from "@/lib/procedures";

import { PasswordForm } from "./password-form";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ flash?: string }>;
}) {
  const session = await requireSession();
  const { flash } = await searchParams;
  const status = await getUserStatus(session.shopId, session.userId);
  const roleName = session.isSuperAdmin ? "Super Admin" : (status?.role_name ?? "—");

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">My account</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">Your sign-in details and password.</p>
      </div>

      <Flash message={flash} />

      <Card data-guide="account-profile">
        <CardHeader>
          <CardTitle>Signed in as</CardTitle>
        </CardHeader>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">Login name</p>
            <p className="mt-1 text-sm font-medium text-[var(--text)]">{session.loginName}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">Role</p>
            <p className="mt-1 text-sm font-medium text-[var(--text)]">{roleName}</p>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Confirm your current password, then choose a new one of at least 8 characters.
          </p>
        </CardHeader>
        <CardBody>
          <PasswordForm />
        </CardBody>
      </Card>
    </div>
  );
}
