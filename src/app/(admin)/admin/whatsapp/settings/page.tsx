import type { Metadata } from 'next';

import { ApiAction } from '@/components/admin/api-action';
import { CopyField } from '@/components/admin/copy-field';
import { AdminPageHeader } from '@/components/admin/page-header';
import { InlineAlert } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { formatDateTime } from '@/lib/utils';
import { getWhatsAppSettingsView } from '@/server/whatsapp/config';

import { SettingsForm } from './settings-form';

export const metadata: Metadata = { title: 'WhatsApp settings' };

export default async function WhatsAppSettingsPage() {
  const user = await requireStaffPermission('whatsapp.configure');
  const view = await getWhatsAppSettingsView(actorFromUser(user));
  const on = view.mode === 'cloud';

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/whatsapp', label: 'WhatsApp' }}
        title="WhatsApp settings"
        description="Connect the school’s WhatsApp number and choose how the bot answers."
      />
      <div className="flex max-w-3xl flex-col gap-6">
        {view.switchedOff ? (
          <InlineAlert tone="warning" title="WhatsApp is switched off on the server">
            WHATSAPP_TRANSPORT is set to &ldquo;off&rdquo;, so nothing is sent whatever is saved
            here. Remove that setting to use these keys.
          </InlineAlert>
        ) : null}
        <Card as="section" aria-labelledby="wa-status-heading" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="wa-status-heading" className="text-fg text-lg font-semibold">
              Connection
            </h2>
            {on ? (
              <Badge tone="success">Connected</Badge>
            ) : (
              <Badge tone="neutral">{view.mode === 'log' ? 'Development' : 'Not connected'}</Badge>
            )}
          </div>
          <p className="text-muted text-sm">
            {on
              ? view.displayPhone
                ? `Families write to ${view.displayPhone}${view.verifiedName ? ` (${view.verifiedName})` : ''}. “Chat on WhatsApp” on the website opens this number.`
                : 'Press Test connection so the website knows which number to open.'
              : view.mode === 'log'
                ? 'On this development site replies are printed to the server console instead of being sent.'
                : 'Nothing is sent or received until the keys below are saved and switched on.'}
            {view.updatedAt ? ` Last changed ${formatDateTime(view.updatedAt)}.` : ''}
          </p>
          {on && !view.canReceive ? (
            <InlineAlert tone="warning" title="Messages cannot arrive yet" live={false}>
              Enter the app secret below. Without it the site cannot tell that a message is really
              from Meta, so it accepts none.
            </InlineAlert>
          ) : null}
          {on ? (
            <div>
              <ApiAction endpoint="/api/admin/whatsapp/test" success="Meta accepted the keys">
                Test connection
              </ApiAction>
            </div>
          ) : null}
        </Card>
        <Card as="section" aria-labelledby="wa-steps-heading" className="flex flex-col gap-4">
          <h2 id="wa-steps-heading" className="text-fg text-lg font-semibold">
            How to connect
          </h2>
          <ol className="text-muted flex list-decimal flex-col gap-2 pl-5 text-sm">
            <li>
              At developers.facebook.com create a Business app and add the WhatsApp product, then
              add the school&apos;s phone number and verify it. A number used this way no longer
              works in the WhatsApp app on a phone.
            </li>
            <li>
              Copy the phone number ID (WhatsApp, API Setup) and the app secret (App settings,
              Basic).
            </li>
            <li>
              In Business settings create a system user, give it the app and the WhatsApp account,
              and generate a token that never expires with whatsapp_business_messaging and
              whatsapp_business_management.
            </li>
            <li>Save the three values below with WhatsApp switched on.</li>
            <li>
              In the app open WhatsApp, Configuration, paste the two values here, press Verify and
              save, and subscribe to &ldquo;messages&rdquo;. Then switch the app to Live.
            </li>
          </ol>
          <CopyField id="wa-webhook" label="Callback URL" value={view.webhook.url} />
          <CopyField id="wa-verify" label="Verify token" value={view.webhook.verifyToken} />
        </Card>
        <SettingsForm
          defaults={{
            enabled: view.enabled,
            phoneNumberId: view.phoneNumberId,
            botEnabled: view.botEnabled,
            welcome: view.welcome,
            aiEnabled: view.aiEnabled,
            aiDailyLimit: view.aiDailyLimit,
          }}
          saved={{
            token: view.tokenLast4,
            appSecret: view.appSecretLast4,
            aiKey: view.aiKeyLast4,
          }}
          fromEnv={view.fromEnv}
        />
      </div>
    </>
  );
}
