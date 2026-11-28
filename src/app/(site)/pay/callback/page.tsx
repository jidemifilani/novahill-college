import type { Metadata } from 'next';
import Link from 'next/link';
import { Clock, XCircle } from 'lucide-react';

import { ReceiptView } from '@/components/billing/receipt-view';
import { PrintButton } from '@/components/results/print-button';
import { buttonClasses } from '@/components/ui/button';
import { InlineAlert, SuccessMark } from '@/components/ui/feedback';
import { Eyebrow, Section } from '@/components/ui/surface';
import { TERM_LABEL } from '@/lib/labels';
import { METHOD_LABEL, PURPOSE_LABEL } from '@/server/billing-service';
import { confirmPayment, getPaymentForCallback } from '@/server/payment-service';
import { getSchoolProfile } from '@/server/settings-service';

export const metadata: Metadata = { title: 'Payment', robots: { index: false } };

/**
 * Where the payment page sends the browser back. The payment is verified
 * with the gateway here (and again by the webhook); the browser's word is
 * never enough.
 */
export default async function PaymentCallbackPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string; trxref?: string; tx_ref?: string }>;
}) {
  const query = await searchParams;
  // Paystack returns ?reference= (and trxref), Flutterwave ?tx_ref=; both are our reference.
  const reference = query.reference ?? query.trxref ?? query.tx_ref ?? '';
  const outcome = reference.length >= 10 ? await confirmPayment(reference, 'callback') : 'unknown';
  const [payment, school] = await Promise.all([
    outcome === 'unknown' ? null : getPaymentForCallback(reference),
    getSchoolProfile(),
  ]);

  const next = payment?.invoice
    ? { href: `/parent/children/${payment.invoice.student.id}/fees`, label: 'Back to fees' }
    : { href: '/admissions/my-application', label: 'Back to the application' };

  const details = payment?.invoice
    ? [
        {
          label: 'Student',
          value: `${payment.invoice.student.firstName} ${payment.invoice.student.lastName}`,
        },
        { label: 'Invoice', value: payment.invoice.number },
        {
          label: 'Term',
          value: `${TERM_LABEL[payment.invoice.term.name]}, ${payment.invoice.term.session.name}`,
        },
      ]
    : payment?.application
      ? [
          {
            label: 'Applicant',
            value: `${payment.application.firstName} ${payment.application.lastName}`,
          },
          { label: 'Application', value: payment.application.reference },
        ]
      : [];

  return (
    <Section className="max-w-3xl pt-14 pb-10 sm:pt-20">
      {!payment ? (
        <InlineAlert tone="warning" title="We could not find that payment">
          If money left your account, keep the bank or card reference and contact the bursary at{' '}
          {school.email}.
        </InlineAlert>
      ) : payment.status === 'SUCCESS' && payment.receiptNumber ? (
        <div className="flex flex-col gap-6">
          <div className="no-print flex flex-col items-start gap-3">
            <SuccessMark />
            <Eyebrow>Payment received</Eyebrow>
            <h1 className="text-headline text-fg">Thank you</h1>
            <p className="text-muted">
              A copy of this receipt has been emailed to you. Print it or save it as a PDF.
            </p>
            <div className="flex flex-wrap gap-2">
              <PrintButton />
              <Link href={next.href} className={buttonClasses('secondary', 'md')}>
                {next.label}
              </Link>
            </div>
          </div>
          <div className="print-area">
            <ReceiptView
              school={school}
              receipt={{
                receiptNumber: payment.receiptNumber,
                amountKobo: payment.amountKobo,
                paidAt: payment.paidAt,
                purpose: PURPOSE_LABEL[payment.purpose],
                method: METHOD_LABEL.ONLINE,
                payer: payment.payerName,
                details,
              }}
            />
          </div>
        </div>
      ) : payment.status === 'FAILED' ? (
        <div className="flex flex-col items-start gap-4">
          <XCircle aria-hidden size={24} strokeWidth={1.75} className="text-danger" />
          <h1 className="text-headline text-fg">Payment not completed</h1>
          <p className="text-muted">
            {payment.failureReason ?? 'The payment was declined or cancelled.'} No money was taken
            for this attempt. You can try again, or pay by bank transfer.
          </p>
          <Link href={next.href} className={buttonClasses('primary', 'md')}>
            Try again
          </Link>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-4">
          <Clock aria-hidden size={24} strokeWidth={1.75} className="text-warning" />
          <h1 className="text-headline text-fg">Waiting for confirmation</h1>
          <p className="text-muted">
            The bank has not confirmed this payment yet. Transfers and USSD can take a few minutes.
            Refresh this page shortly. You will also get an email as soon as it is confirmed.
          </p>
          <Link
            href={`/pay/callback?reference=${encodeURIComponent(reference)}`}
            className={buttonClasses('secondary', 'md')}
          >
            Check again
          </Link>
        </div>
      )}
    </Section>
  );
}
