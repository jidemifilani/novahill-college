import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

import { OfferLetter } from '@/components/admissions/offer-letter';
import { PayButton } from '@/components/billing/pay-button';
import { PrintButton } from '@/components/results/print-button';
import { Section } from '@/components/ui/surface';
import { currentApplicantId } from '@/lib/auth/applicant-access';
import { formatNaira } from '@/lib/money';
import { getOfferLetter } from '@/server/applicant-service';
import { checkoutOptions } from '@/server/payment-service';

import { AcceptOfferButton } from '../applicant-actions';

export const metadata: Metadata = { title: 'Offer letter', robots: { index: false } };

export default async function OfferLetterPage() {
  const applicationId = await currentApplicantId();
  if (!applicationId) redirect('/admissions/my-application');
  const letter = await getOfferLetter(applicationId);
  if (!letter) notFound();
  const open = letter.application.status === 'OFFERED' && !letter.application.offerAcceptedAt;
  const feeKobo = letter.ops.acceptanceFeeNaira * 100;
  const providers = await checkoutOptions();

  return (
    <Section className="max-w-3xl pt-14 pb-16 sm:pt-20">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admissions/my-application"
          transitionTypes={['nav-back']}
          className="text-muted hover:text-fg inline-flex min-h-11 items-center gap-1.5 text-sm font-medium"
        >
          <ArrowLeft aria-hidden size={16} strokeWidth={1.75} /> Your application
        </Link>
        <div className="flex flex-wrap gap-2">
          <PrintButton />
          {open ? (
            feeKobo > 0 ? (
              providers.length > 0 ? (
                <PayButton
                  endpoint="/api/public/applicant/pay"
                  body={{ purpose: 'ACCEPTANCE_FEE' }}
                  providers={providers}
                >
                  Accept and pay {formatNaira(feeKobo)}
                </PayButton>
              ) : null
            ) : (
              <AcceptOfferButton />
            )
          ) : null}
        </div>
      </div>
      <h1 className="sr-only">Offer letter</h1>
      <div className="print-area">
        <OfferLetter letter={letter} />
      </div>
    </Section>
  );
}
