import type { Metadata } from 'next';
import Link from 'next/link';
import { FileSearch } from 'lucide-react';

import { EmptyState, InlineAlert } from '@/components/ui/feedback';
import { Card, Eyebrow, Section } from '@/components/ui/surface';
import { mailDelivers } from '@/lib/mailer';
import { formatNaira } from '@/lib/money';
import { checkoutOptions } from '@/server/payment-service';
import { getResultPinSettings, listCheckableTerms } from '@/server/result-pin-service';
import { getSchoolProfile } from '@/server/settings-service';

import { BuyForm } from './buy-form';

export const metadata: Metadata = {
  title: 'Buy a result PIN',
  description: 'Pay online for a result PIN to open and print a term report card.',
};

export default async function BuyResultPinPage() {
  const [terms, settings, providers, school] = await Promise.all([
    listCheckableTerms(),
    getResultPinSettings(),
    checkoutOptions(),
    getSchoolProfile(),
  ]);
  const price = formatNaira(settings.priceNaira * 100);

  return (
    <Section className="max-w-3xl pt-14 pb-10 sm:pt-20">
      <div className="rise-in mb-8 flex flex-col gap-4">
        <Eyebrow>Results</Eyebrow>
        <h1 className="text-headline text-fg">Buy a result PIN</h1>
        <p className="text-muted text-lg">
          A PIN costs {price} and opens one student&apos;s report card for one term. It works{' '}
          {settings.maxUses} {settings.maxUses === 1 ? 'time' : 'times'} on the result checker, and
          the report card also opens in the student and parent portals. The PIN is shown on your
          receipt{mailDelivers() ? ' and emailed to you' : ''}.
        </p>
      </div>
      {settings.priceNaira <= 0 ? (
        <InlineAlert tone="info" title="Result PINs are not sold online">
          Please ask the school office for a PIN, or call {school.phone}.
        </InlineAlert>
      ) : providers.length === 0 ? (
        <InlineAlert tone="warning" title="Online payment is not available at the moment">
          Please buy a PIN at the bursary, or try again later.
        </InlineAlert>
      ) : terms.length === 0 ? (
        <Card>
          <EmptyState icon={FileSearch} title="No results have been released yet">
            You can buy a PIN once the school publishes a term&apos;s report cards.
          </EmptyState>
        </Card>
      ) : (
        <BuyForm terms={terms} providers={providers} price={price} />
      )}
      <p className="text-muted mt-6">
        Already have a PIN?{' '}
        <Link
          href="/results/check"
          className="text-accent-text font-medium underline underline-offset-2"
        >
          Go to the result checker
        </Link>
        .
      </p>
    </Section>
  );
}
