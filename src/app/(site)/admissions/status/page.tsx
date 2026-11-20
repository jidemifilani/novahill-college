import type { Metadata } from 'next';

import { Eyebrow, Section } from '@/components/ui/surface';

import { StatusForm } from './status-form';

export const metadata: Metadata = {
  title: 'Application status',
  description: 'Track an admission application with its reference number.',
};

export default async function StatusPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string }>;
}) {
  const { reference } = await searchParams;
  const initial =
    typeof reference === 'string' && /^NHC-\d{2}-\d{5}$/i.test(reference)
      ? reference.toUpperCase()
      : '';

  return (
    <Section className="max-w-3xl pt-14 sm:pt-20">
      <div className="rise-in mb-8 flex flex-col gap-4">
        <Eyebrow>Admissions</Eyebrow>
        <h1 className="text-headline text-fg">Check an application</h1>
        <p className="text-muted text-lg">
          Enter the reference from your confirmation email and the email address you applied with.
          We never show contact details or staff notes here.
        </p>
      </div>
      <StatusForm initialReference={initial} />
    </Section>
  );
}
