import type { Metadata } from 'next';

import { ApiAction } from '@/components/admin/api-action';
import { CopyField } from '@/components/admin/copy-field';
import { AdminPageHeader } from '@/components/admin/page-header';
import { InlineAlert } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { formatDateTime } from '@/lib/utils';
import { getPaymentSettingsView, type ProviderView } from '@/server/payments/settings';

import { PaymentSettingsForm } from './payment-settings-form';

export const metadata: Metadata = { title: 'Online payments' };

const StatusBadge = ({ view }: { view: ProviderView }) => {
  if (!view.secretKeyLast4) return <Badge tone="neutral">Not set up</Badge>;
  if (!view.enabled) return <Badge tone="neutral">Off</Badge>;
  return view.mode === 'live' ? (
    <Badge tone="success">Live</Badge>
  ) : (
    <Badge tone="warning">On, test mode</Badge>
  );
};

const ProviderStatus = ({
  name,
  label,
  view,
  webhookUrl,
}: {
  name: 'paystack' | 'flutterwave';
  label: string;
  view: ProviderView;
  webhookUrl: string;
}) => (
  <Card className="flex flex-col gap-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-fg text-lg font-semibold">{label}</h2>
      <StatusBadge view={view} />
    </div>
    <dl className="text-muted grid gap-1 text-sm">
      <div>
        <dt className="inline">Secret key: </dt>
        <dd className="text-fg inline font-mono">
          {view.secretKeyLast4 ? `…${view.secretKeyLast4}` : 'none'}
        </dd>
        {view.source === 'environment' ? (
          <dd className="inline"> (from the server&apos;s environment variables)</dd>
        ) : null}
      </div>
      {name === 'flutterwave' ? (
        <div>
          <dt className="inline">Webhook secret hash: </dt>
          <dd className="text-fg inline">{view.secretHashSet ? 'set' : 'not set'}</dd>
        </div>
      ) : null}
      {view.updatedAt ? (
        <div>
          <dt className="inline">Last changed: </dt>
          <dd className="inline">{formatDateTime(view.updatedAt)}</dd>
        </div>
      ) : null}
    </dl>
    <CopyField
      id={`${name}-webhook`}
      label="Webhook URL for the provider's dashboard"
      value={webhookUrl}
    />
    {view.secretKeyLast4 ? (
      <div>
        <ApiAction
          endpoint="/api/admin/payments/test"
          body={{ provider: name }}
          success={`${label} accepted the key`}
        >
          Test connection
        </ApiAction>
      </div>
    ) : null}
  </Card>
);

export default async function OnlinePaymentsPage() {
  const user = await requireStaffPermission('payment.configure');
  const view = await getPaymentSettingsView(actorFromUser(user));

  return (
    <>
      <AdminPageHeader
        title="Online payments"
        description="Let parents and applicants pay fees online with Paystack, Flutterwave or both. With both on, they choose. Use test keys first, then switch to live keys."
      />
      <div className="flex flex-col gap-6">
        {view.switchedOff ? (
          <InlineAlert tone="warning" title="Online payment is switched off on the server">
            PAYMENTS_PROVIDER is set to &ldquo;off&rdquo;, so no provider is offered whatever is
            saved here. Remove that setting to use these providers.
          </InlineAlert>
        ) : view.simulatorActive ? (
          <InlineAlert tone="info" title="The test checkout is standing in" live={false}>
            No provider is switched on, so this development site uses its built-in test checkout. No
            money moves. It is never offered on the live site.
          </InlineAlert>
        ) : null}
        <div className="grid gap-4 lg:grid-cols-2">
          <ProviderStatus
            name="paystack"
            label="Paystack"
            view={view.paystack}
            webhookUrl={view.webhookUrls.paystack}
          />
          <ProviderStatus
            name="flutterwave"
            label="Flutterwave"
            view={view.flutterwave}
            webhookUrl={view.webhookUrls.flutterwave}
          />
        </div>
        <PaymentSettingsForm
          defaults={{
            paystack: { enabled: view.paystack.enabled, publicKey: view.paystack.publicKey },
            flutterwave: {
              enabled: view.flutterwave.enabled,
              publicKey: view.flutterwave.publicKey,
            },
          }}
          saved={{
            paystack: view.paystack.source === 'dashboard' ? view.paystack.secretKeyLast4 : null,
            flutterwave:
              view.flutterwave.source === 'dashboard' ? view.flutterwave.secretKeyLast4 : null,
            flutterwaveHash: view.flutterwave.secretHashSet,
          }}
        />
      </div>
    </>
  );
}
