import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { InlineAlert } from '@/components/ui/feedback';
import { Card, Eyebrow, Section } from '@/components/ui/surface';
import { db } from '@/lib/db';
import { formatNaira } from '@/lib/money';
import { PURPOSE_LABEL } from '@/server/billing-service';
import { isProduction } from '@/lib/env';

import { SimulatorButtons } from './simulator-buttons';

export const metadata: Metadata = { title: 'Payment simulator', robots: { index: false } };

/** Stands in for Paystack's or Flutterwave's checkout outside production. Never moves money. */
export default async function SimulatorPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string }>;
}) {
  if (isProduction) notFound();
  const { reference } = await searchParams;
  const payment = reference
    ? await db.payment.findUnique({
        where: { reference },
        select: { amountKobo: true, purpose: true, status: true, payerEmail: true, provider: true },
      })
    : null;
  if (!payment || !reference || payment.provider !== 'SIMULATOR') notFound();

  return (
    <Section className="max-w-xl pt-14 pb-10 sm:pt-20">
      <Card className="flex flex-col gap-5">
        <Eyebrow>Test checkout</Eyebrow>
        <h1 className="text-title text-fg">{formatNaira(payment.amountKobo)}</h1>
        <p className="text-muted">
          {PURPOSE_LABEL[payment.purpose]} for {payment.payerEmail}.
        </p>
        <InlineAlert tone="warning" title="This is the payment simulator" live={false}>
          It stands in for Paystack and Flutterwave while the site is being set up. No card is
          charged and no money moves. Switch a provider on under Online payments in the staff area
          to take real payments.
        </InlineAlert>
        {payment.status === 'PENDING' ? (
          <SimulatorButtons reference={reference} />
        ) : (
          <p className="text-muted">This payment has already been completed.</p>
        )}
      </Card>
    </Section>
  );
}
