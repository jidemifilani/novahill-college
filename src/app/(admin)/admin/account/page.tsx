import type { Metadata } from 'next';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { ChangePasswordForm } from '@/components/forms/password-forms';
import { Badge, Card } from '@/components/ui/surface';
import { requireStaffPage } from '@/lib/auth/guards';
import { serverEnv } from '@/lib/env';

export const metadata: Metadata = { title: 'My account' };

export default async function AccountPage() {
  const user = await requireStaffPage();
  return (
    <>
      <AdminPageHeader
        title="My account"
        description="Your details and password. Ask an administrator to change your role."
      />
      <div className="grid max-w-5xl gap-4 lg:grid-cols-[1fr_1.3fr]">
        <Card className="flex flex-col gap-3">
          <dl className="flex flex-col gap-3 text-sm">
            <div>
              <dt className="text-subtle">Name</dt>
              <dd className="text-fg font-medium">{user.fullName}</dd>
            </div>
            <div>
              <dt className="text-subtle">Email</dt>
              <dd className="text-fg font-medium">{user.email}</dd>
            </div>
            <div>
              <dt className="text-subtle">Roles</dt>
              <dd className="mt-1 flex flex-wrap gap-1">
                {user.roles.map((role) => (
                  <Badge key={role.key} tone="neutral">
                    {role.name}
                  </Badge>
                ))}
              </dd>
            </div>
            <div>
              <dt className="text-subtle">Permissions</dt>
              <dd className="text-fg font-medium tabular-nums">
                {user.isSuperAdmin ? 'All' : user.permissions.size}
              </dd>
            </div>
            <div>
              <dt className="text-subtle">Two-factor sign-in</dt>
              <dd className="mt-1 flex flex-wrap items-center gap-2">
                <Badge
                  tone={user.mfaEnabled ? 'success' : user.mfaRequired ? 'warning' : 'neutral'}
                >
                  {user.mfaEnabled ? 'On' : 'Off'}
                </Badge>
                <Link
                  href="/admin/account/two-factor"
                  className="text-accent-text inline-flex min-h-11 items-center gap-1.5 font-semibold underline-offset-2 hover:underline"
                >
                  <ShieldCheck aria-hidden size={16} strokeWidth={1.75} />
                  {user.mfaEnabled ? 'Manage' : 'Set up'}
                </Link>
              </dd>
            </div>
          </dl>
        </Card>
        <Card>
          <h2 className="text-fg mb-4 text-lg font-semibold">Change password</h2>
          <ChangePasswordForm
            endpoint="/api/auth/staff/change-password"
            minLength={serverEnv.PASSWORD_MIN_LENGTH}
            personal={[user.email, user.firstName, user.lastName]}
          />
        </Card>
      </div>
    </>
  );
}
