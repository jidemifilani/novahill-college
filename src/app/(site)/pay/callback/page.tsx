import type { Metadata } from 'next';
import Link from 'next/link';
import { Clock, KeyRound, XCircle } from 'lucide-react';

import { ReceiptView } from '@/components/billing/receipt-view';
import { PrintButton } from '@/components/results/print-button';
import { buttonClasses } from '@/components/ui/button';
import { InlineAlert, SuccessMark } from '@/components/ui/feedback';
import { Card, Eyebrow, Section } from '@/components/ui/surface';
import { TERM_LABEL } from '@/lib/labels';
import { mailDelivers } from '@/lib/mailer';
import { METHOD_LABEL, PURPOSE_LABEL } from '@/server/billing-service';
import { confirmPayment, getPaymentForCallback } from '@/server/payment-service';
import { feesPaidPinFor, revealPin } from '@/server/result-pin-service';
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

  const pinFor =
    payment?.purpose === 'RESULT_PIN' && payment.student && payment.term
      ? { student: payment.student, term: payment.term }
      : null;
  const next = payment?.invoice
    ? { href: `/parent/children/${payment.invoice.student.id}/fees`, label: 'Back to fees' }
    : pinFor
      ? {
          href: `/results/check?admission=${encodeURIComponent(pinFor.student.admissionNumber)}&term=${pinFor.term.id}`,
          label: 'Check the result now',
        }
      : { href: '/admissions/my-application', label: 'Back to the application' };
  const pin =
    payment?.resultPin && !payment.resultPin.revokedAt
      ? { ...payment.resultPin, value: revealPin(payment.resultPin.pinSealed) }
      : payment?.status === 'SUCCESS' && payment.invoice?.status === 'PAID'
        ? await feesPaidPinFor(payment.invoice.student.id, payment.invoice.term.id)
        : null;

  const details = pinFor
    ? [
        { label: 'Student', value: `${pinFor.student.firstName} ${pinFor.student.lastName}` },
        { label: 'Admission number', value: pinFor.student.admissionNumber },
        {
          label: 'Term',
          value: `${TERM_LABEL[pinFor.term.name]}, ${pinFor.term.session.name}`,
        },
        ...(pin ? [{ label: 'PIN serial', value: pin.serial }] : []),
      ]
    : payment?.invoice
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
              {pin
                ? `Your result PIN is below.${mailDelivers() ? ' It has also been emailed to you with this receipt.' : ' Print this page or write the PIN down.'}`
                : `${mailDelivers() ? 'A copy of this receipt has been emailed to you. ' : ''}Print it or save it as a PDF.`}
            </p>
            <div className="flex flex-wrap gap-2">
              {pin ? (
                <>
                  <Link href={next.href} className={buttonClasses('primary', 'md')}>
                    {next.label}
                  </Link>
                  <PrintButton />
                </>
              ) : (
                <>
                  <PrintButton />
                  <Link href={next.href} className={buttonClasses('secondary', 'md')}>
                    {next.label}
                  </Link>
                </>
              )}
            </div>
          </div>
          <div className="print-area flex flex-col gap-6">
            {pin ? (
              <Card className="flex flex-col gap-2">
                <span className="text-muted inline-flex items-center gap-2 text-sm font-medium">
                  <KeyRound aria-hidden size={16} strokeWidth={1.75} /> Result PIN
                </span>
                <p className="text-fg font-mono text-3xl font-semibold tracking-wider">
                  {pin.value ?? 'Ask the school office to read it out'}
                </p>
                <p className="text-muted text-sm">
                  Serial {pin.serial}. Works {pin.maxUses} {pin.maxUses === 1 ? 'time' : 'times'} on
                  the result checker ({pin.useCount} used so far). Keep it private: anyone with the
                  PIN and the admission number can see the result.
                </p>
              </Card>
            ) : null}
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
          <Link
            href={pinFor ? '/results/buy' : next.href}
            className={buttonClasses('primary', 'md')}
          >
            Try again
          </Link>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-4">
          <Clock aria-hidden size={24} strokeWidth={1.75} className="text-warning" />
          <h1 className="text-headline text-fg">Waiting for confirmation</h1>
          <p className="text-muted">
            The bank has not confirmed this payment yet. Transfers and USSD can take a few minutes.
            Refresh this page shortly.
            {mailDelivers() ? ' You will also get an email as soon as it is confirmed.' : ''}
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
