import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/page-header';
import { InlineAlert } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPage } from '@/lib/auth/guards';
import { formatDate } from '@/lib/utils';
import { getMfaStatus } from '@/server/mfa-service';

import { MfaManager } from './mfa-manager';

export const metadata: Metadata = { title: 'Two-factor sign-in' };

export default async function TwoFactorPage({
  searchParams,
}: {
  searchParams: Promise<{ required?: string }>;
}) {
  const user = await requireStaffPage({ allowMfaSetup: true });
  const [{ required: requiredParam }, status] = await Promise.all([
    searchParams,
    getMfaStatus(actorFromUser(user)),
  ]);
  const mustSetUp = status.required && !status.enabled;

  return (
    <>
      <AdminPageHeader
        title="Two-factor sign-in"
        back={{ href: '/admin/account', label: 'My account' }}
        description="A code from your phone as well as your password, so a stolen password alone cannot open your account."
      />
      <div className="flex max-w-3xl flex-col gap-4">
        {mustSetUp && requiredParam ? (
          <InlineAlert tone="warning" title="Set this up to continue">
            Your role can change results, roles or records, so the school requires two-factor
            sign-in. It takes about two minutes.
          </InlineAlert>
        ) : null}
        <Card className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-fg text-lg font-semibold">Authenticator app</h2>
            {status.enabled ? (
              <Badge tone="success">On since {formatDate(status.enabledAt)}</Badge>
            ) : (
              <Badge tone={status.required ? 'warning' : 'neutral'}>Off</Badge>
            )}
            {status.required ? <Badge tone="neutral">Required for your role</Badge> : null}
          </div>
          <MfaManager
            email={user.email}
            status={{
              enabled: status.enabled,
              enabledAt: status.enabledAt?.toISOString() ?? null,
              recoveryCodesLeft: status.recoveryCodesLeft,
              required: status.required,
            }}
          />
        </Card>
      </div>
    </>
  );
}
