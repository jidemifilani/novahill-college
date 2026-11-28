import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarClock, CircleDot, FileCheck2, FileText, Receipt } from 'lucide-react';

import { PayButton } from '@/components/billing/pay-button';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState, InlineAlert } from '@/components/ui/feedback';
import { Badge, Card, Eyebrow, Section } from '@/components/ui/surface';
import { currentApplicantId } from '@/lib/auth/applicant-access';
import { APPLICATION_STATUS_LABEL } from '@/lib/labels';
import { formatNaira } from '@/lib/money';
import { formatDate, formatDateTime } from '@/lib/utils';
import { DOCUMENT_PURPOSES, getApplicantOverview } from '@/server/applicant-service';
import { checkoutOptions } from '@/server/payment-service';

import {
  AcceptOfferButton,
  BookSlotButton,
  DocumentUpload,
  RemoveDocumentButton,
} from './applicant-actions';

export const metadata: Metadata = { title: 'Your application', robots: { index: false } };

/**
 * One applicant's page: status, fee, assessment booking, documents and the
 * offer. Reached through the status checker, which proves the reference and
 * email and grants a two-hour signed cookie.
 */
export default async function MyApplicationPage() {
  const applicationId = await currentApplicantId();
  const overview = applicationId ? await getApplicantOverview(applicationId) : null;

  if (!overview) {
    return (
      <Section className="max-w-2xl pt-14 pb-16 sm:pt-20">
        <Card className="flex flex-col items-start gap-4">
          <Eyebrow>Admissions</Eyebrow>
          <h1 className="text-title text-fg">Check your status first</h1>
          <p className="text-muted">
            For your security, this page opens after you enter your application reference and email,
            and closes again after two hours.
          </p>
          <Link href="/admissions/status" className={buttonClasses('primary', 'md')}>
            Check application status
          </Link>
        </Card>
      </Section>
    );
  }

  const { application, fee, acceptance } = overview;
  const providers = await checkoutOptions();
  const online = providers.length > 0;
  const documentLabel = (purpose: string) =>
    DOCUMENT_PURPOSES[purpose as keyof typeof DOCUMENT_PURPOSES] ?? 'Document';

  return (
    <Section className="max-w-4xl pt-14 pb-16 sm:pt-20">
      <div className="rise-in mb-8 flex flex-col gap-3">
        <Eyebrow>
          {application.reference} · {overview.entryLevelLabel}
        </Eyebrow>
        <h1 className="text-headline text-fg">{application.firstName}&apos;s application</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="accent">{overview.statusLabel}</Badge>
          <span className="text-muted text-sm">Submitted {formatDate(application.createdAt)}</span>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {acceptance.open || application.status === 'ADMITTED' || acceptance.acceptedAt ? (
          <Card holo as="section" aria-labelledby="offer-heading" className="flex flex-col gap-3">
            <h2 id="offer-heading" className="text-title text-fg">
              {acceptance.acceptedAt ? 'Offer accepted' : 'You have an offer'}
            </h2>
            <p className="text-muted">
              {acceptance.acceptedAt
                ? `You accepted the offer on ${formatDate(acceptance.acceptedAt)}. The admissions office will contact you about registration.`
                : `Read the offer letter, then accept it${acceptance.kobo > 0 ? ` by paying the acceptance fee of ${formatNaira(acceptance.kobo)}` : ''}.`}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/admissions/my-application/offer"
                className={buttonClasses('secondary', 'md')}
              >
                <FileText aria-hidden size={16} strokeWidth={1.75} /> Read the offer letter
              </Link>
              {acceptance.open ? (
                acceptance.kobo > 0 ? (
                  online ? (
                    <PayButton
                      endpoint="/api/public/applicant/pay"
                      body={{ purpose: 'ACCEPTANCE_FEE' }}
                      providers={providers}
                    >
                      Accept and pay {formatNaira(acceptance.kobo)}
                    </PayButton>
                  ) : null
                ) : (
                  <AcceptOfferButton />
                )
              ) : null}
            </div>
          </Card>
        ) : null}

        {fee.kobo > 0 ? (
          <Card as="section" aria-labelledby="fee-heading" className="flex flex-col gap-3">
            <h2 id="fee-heading" className="text-fg text-lg font-semibold">
              Application fee
            </h2>
            {fee.due ? (
              <>
                <p className="text-muted">
                  The application fee of {formatNaira(fee.kobo)} is due before the entrance
                  assessment can be booked.
                </p>
                {online ? (
                  <div>
                    <PayButton
                      endpoint="/api/public/applicant/pay"
                      body={{ purpose: 'APPLICATION_FEE' }}
                      providers={providers}
                    >
                      Pay {formatNaira(fee.kobo)} online
                    </PayButton>
                  </div>
                ) : (
                  <p className="text-muted text-sm">
                    Please pay at the bursary or by bank transfer, quoting {application.reference}.
                  </p>
                )}
              </>
            ) : (
              <p className="text-muted">Paid on {formatDate(fee.paidAt)}. Thank you.</p>
            )}
          </Card>
        ) : null}

        <Card as="section" aria-labelledby="assessment-heading" className="flex flex-col gap-3">
          <h2 id="assessment-heading" className="text-fg text-lg font-semibold">
            Entrance assessment
          </h2>
          {application.slot ? (
            <InlineAlert tone="info" title="Booked" live={false}>
              <span className="inline-flex flex-wrap items-center gap-2">
                <CalendarClock aria-hidden size={16} strokeWidth={1.75} />
                {formatDateTime(application.slot.startsAt)} at {application.slot.location}. Please
                arrive 30 minutes early with a pen, a pencil and this reference.
              </span>
            </InlineAlert>
          ) : null}
          {overview.canBook ? (
            overview.slots.length === 0 ? (
              <p className="text-muted text-sm">
                No sessions are open for booking right now. We will contact you with a date, or
                check back soon.
              </p>
            ) : (
              <>
                <p className="text-muted text-sm">
                  {application.slot
                    ? 'You can change to another session up to a day before.'
                    : 'Choose a session that suits you.'}
                </p>
                <ul className="flex flex-col gap-2">
                  {overview.slots.map((slot) => (
                    <li
                      key={slot.id}
                      className="border-line flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3"
                    >
                      <div className="flex flex-col">
                        <span className="text-fg font-medium">{formatDateTime(slot.startsAt)}</span>
                        <span className="text-muted text-sm">
                          {slot.location} · {slot.remaining} place{slot.remaining === 1 ? '' : 's'}{' '}
                          left
                        </span>
                      </div>
                      {slot.id === application.slotId ? (
                        <Badge tone="success">Your session</Badge>
                      ) : (
                        <BookSlotButton
                          slotId={slot.id}
                          label={`${formatDateTime(slot.startsAt)}, ${slot.location}`}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )
          ) : !application.slot ? (
            <p className="text-muted text-sm">
              {fee.due
                ? 'Booking opens once the application fee is paid.'
                : `Booking is not available while the application is "${APPLICATION_STATUS_LABEL[application.status]}".`}
            </p>
          ) : null}
        </Card>

        <Card as="section" aria-labelledby="documents-heading" className="flex flex-col gap-4">
          <h2 id="documents-heading" className="text-fg text-lg font-semibold">
            Documents
          </h2>
          {overview.documents.length === 0 ? (
            <EmptyState icon={FileCheck2} title="No documents yet">
              Upload the birth certificate, the latest school report and a passport photograph. You
              can also bring them on assessment day.
            </EmptyState>
          ) : (
            <ul className="flex flex-col gap-2">
              {overview.documents.map((document) => (
                <li
                  key={document.id}
                  className="border-line flex items-center justify-between gap-3 rounded-md border px-4 py-2"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="text-fg text-sm font-medium">
                      {documentLabel(document.purpose)}
                    </span>
                    <span className="text-muted truncate text-xs">
                      {document.fileName} · {Math.ceil(document.sizeBytes / 1024)} KB
                    </span>
                  </span>
                  {overview.canUpload ? (
                    <RemoveDocumentButton fileId={document.id} name={document.fileName} />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {overview.canUpload ? <DocumentUpload /> : null}
        </Card>

        {overview.receipts.length > 0 ? (
          <Card as="section" aria-labelledby="receipts-heading" className="flex flex-col gap-2">
            <h2 id="receipts-heading" className="text-fg text-lg font-semibold">
              Receipts
            </h2>
            <ul className="flex flex-col gap-1">
              {overview.receipts.map((receipt) => (
                <li key={receipt.reference}>
                  <Link
                    href={`/pay/callback?reference=${encodeURIComponent(receipt.reference)}`}
                    className="text-accent-text inline-flex min-h-11 items-center gap-2 text-sm underline-offset-2 hover:underline"
                  >
                    <Receipt aria-hidden size={16} strokeWidth={1.75} />
                    {receipt.receiptNumber} · {formatNaira(receipt.amountKobo)}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}

        <Card as="section" aria-labelledby="history-heading">
          <h2 id="history-heading" className="text-fg mb-3 text-lg font-semibold">
            History
          </h2>
          <ol className="flex flex-col gap-2">
            {application.events.map((event, index) => (
              <li
                key={`${event.toStatus}-${index}`}
                className="text-muted flex items-center gap-3 text-sm"
              >
                <CircleDot
                  aria-hidden
                  size={16}
                  strokeWidth={1.75}
                  className={
                    index === application.events.length - 1 ? 'text-accent-text' : 'text-subtle'
                  }
                />
                <span className="text-fg">{APPLICATION_STATUS_LABEL[event.toStatus]}</span>
                <span>{formatDate(event.createdAt)}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </Section>
  );
}
