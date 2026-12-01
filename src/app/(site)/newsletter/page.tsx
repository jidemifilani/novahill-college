import type { Metadata } from 'next';
import Link from 'next/link';

import { EmailOff } from '@/components/site/email-off';
import { Card, Eyebrow, Section } from '@/components/ui/surface';
import { mailDelivers } from '@/lib/mailer';
import { getSchoolProfile } from '@/server/settings-service';

import { SubscribeForm } from './subscribe-form';

export const metadata: Metadata = {
  title: 'Newsletter',
  description: 'School news by email, three or four times a year.',
};

export default async function NewsletterPage() {
  const school = await getSchoolProfile();
  return (
    <Section className="max-w-3xl pt-14 pb-10 sm:pt-20">
      <div className="rise-in mb-8 flex flex-col gap-4">
        <Eyebrow>Newsletter</Eyebrow>
        <h1 className="text-headline text-fg">News from {school.schoolName}, by email</h1>
        <p className="text-muted text-lg">
          Once a term we send the best of our{' '}
          <Link href="/news" className="text-accent-text underline underline-offset-2">
            news
          </Link>
          : achievements, events and what is coming up. Parents with a parent portal account get it
          already. Unsubscribe with one click at any time.
        </p>
      </div>
      {mailDelivers() ? (
        <Card>
          <SubscribeForm />
        </Card>
      ) : (
        <EmailOff>We cannot take newsletter sign-ups at the moment.</EmailOff>
      )}
    </Section>
  );
}
