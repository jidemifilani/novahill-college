import type { Metadata } from 'next';
import Link from 'next/link';

import { ChangePasswordForm } from '@/components/forms/password-forms';
import { buttonClasses } from '@/components/ui/button';
import { Card, Eyebrow } from '@/components/ui/surface';
import { requireParentPage } from '@/lib/auth/guards';
import { serverEnv } from '@/lib/env';

import { toE164 } from '@/lib/phone';
import { formatDate } from '@/lib/utils';
import { wantsNewsletter } from '@/server/newsletter-service';
import { connectedNumber } from '@/server/whatsapp/config';
import { whatsAppLinkFor } from '@/server/whatsapp/family';

import { PreferencesForm } from './preferences-form';
import { SignOutEverywhere } from './sign-out-everywhere';
import { WhatsAppCard } from './whatsapp-card';

export const metadata: Metadata = { title: 'My account' };

export default async function ParentAccountPage() {
  const guardian = await requireParentPage();
  const [number, link] = await Promise.all([connectedNumber(), whatsAppLinkFor(guardian.id)]);
  const chat = toE164(number);
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <Eyebrow>Parent portal</Eyebrow>
        <h1 className="text-headline text-fg">My account</h1>
        <p className="text-muted">
          Signed in as <span className="text-fg font-medium">{guardian.email}</span>. To change this
          email, contact the school office.
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-4">
          <h2 className="text-fg text-lg font-semibold">How we reach you</h2>
          <PreferencesForm
            phone={guardian.phone ?? ''}
            channel={guardian.preferredChannel}
            newsletter={await wantsNewsletter(guardian.id)}
          />
        </Card>
        <Card as="section" aria-labelledby="whatsapp-heading" className="flex flex-col gap-4">
          <h2 id="whatsapp-heading" className="text-fg text-lg font-semibold">
            Your child on WhatsApp
          </h2>
          <WhatsAppCard
            phone={toE164(guardian.phone)}
            chatHref={chat ? `https://wa.me/${chat.slice(1)}?text=Menu` : null}
            connected={
              link?.linkedUntil
                ? { phone: link.phone ?? 'Your number', until: formatDate(link.linkedUntil) }
                : null
            }
          />
        </Card>
        <Card as="section" aria-labelledby="app-heading" className="flex flex-col gap-4">
          <h2 id="app-heading" className="text-fg text-lg font-semibold">
            The app on your phone
          </h2>
          <p className="text-muted">
            Save this portal on your home screen like an app. Lost your phone, or used somebody
            else&apos;s? Sign out everywhere.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href="/app" className={buttonClasses('primary', 'md')}>
              Get the app
            </Link>
            <SignOutEverywhere />
          </div>
        </Card>
        <Card>
          <h2 className="text-fg mb-4 text-lg font-semibold">Change password</h2>
          <ChangePasswordForm
            endpoint="/api/parent/change-password"
            minLength={serverEnv.PASSWORD_MIN_LENGTH}
            personal={[guardian.email, guardian.firstName, guardian.lastName]}
          />
        </Card>
      </div>
    </div>
  );
}
