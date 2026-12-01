import type { Metadata } from 'next';
import Link from 'next/link';

import { buttonClasses } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Eyebrow, Section } from '@/components/ui/surface';
import { getSchoolProfile } from '@/server/settings-service';

import { ApplicationForm } from './application-form';
import { mailDelivers } from '@/lib/mailer';

export const metadata: Metadata = {
  title: 'Apply for admission',
  description: 'Online application for JSS and SSS admission.',
};

export default async function ApplyPage() {
  const school = await getSchoolProfile();

  return (
    <Section className="max-w-4xl pt-14 sm:pt-20">
      <div className="rise-in mb-8 flex flex-col gap-4">
        <Eyebrow>Admissions · {school.admissionsSession}</Eyebrow>
        <h1 className="text-headline text-fg">Apply for a place</h1>
        <p className="text-muted text-lg">
          Tell us about your child and how to reach you. Nothing is paid now; the assessment fee is
          collected on the day.
        </p>
      </div>
      {school.admissionsOpen ? (
        <ApplicationForm session={school.admissionsSession} emailOn={mailDelivers()} />
      ) : (
        <div className="flex flex-col items-start gap-4">
          <InlineAlert tone="warning" title="Online applications are closed at the moment">
            Send us a message and we will add your child to the waiting list for the next intake.
          </InlineAlert>
          <Link href="/contact?topic=ADMISSIONS" className={buttonClasses('primary', 'md')}>
            Contact admissions
          </Link>
        </div>
      )}
    </Section>
  );
}
