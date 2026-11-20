import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CircleDot, Download, FileText } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { ApplicationStatusBadge } from '@/components/admin/status-badges';
import { Badge, Card } from '@/components/ui/surface';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { dateToLagosLocal } from '@/lib/dates';
import { isUuid } from '@/lib/ids';
import { APPLICATION_STATUS_LABEL, CLASS_LEVEL_LABEL, STREAM_LABEL } from '@/lib/labels';
import { can } from '@/lib/rbac/guard';
import { formatDate, formatDateTime } from '@/lib/utils';
import { listClasses } from '@/server/academic-service';
import { DOCUMENT_PURPOSES, getApplicationExtras } from '@/server/applicant-service';
import { getApplication } from '@/server/application-service';
import { formatNaira } from '@/lib/money';

import { EnrollPanel, StatusUpdateForm } from './application-actions';

export const metadata: Metadata = { title: 'Application' };

const Detail = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div>
    <dt className="text-subtle text-sm">{label}</dt>
    <dd className="text-fg">{value || <span className="text-subtle">Not given</span>}</dd>
  </div>
);

export default async function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('application.read');
  const { id } = await params;
  if (!isUuid(id)) notFound();

  let application;
  try {
    application = await getApplication(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const extras = await getApplicationExtras(actorFromUser(user), id);

  const canEnroll =
    can(user, 'application.enroll') &&
    can(user, 'student.create') &&
    !application.student &&
    (application.status === 'OFFERED' || application.status === 'ADMITTED');
  const classes = canEnroll
    ? (await listClasses())
        .filter((item) => item.level === application.entryLevel)
        .map((item) => ({
          id: item.id,
          name: item.name,
          full: item._count.students >= item.capacity,
        }))
    : [];

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/admissions', label: 'All applications' }}
        title={`${application.firstName} ${application.lastName}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums">{application.reference}</span>
            <span aria-hidden>·</span>
            <span>{CLASS_LEVEL_LABEL[application.entryLevel]}</span>
            <ApplicationStatusBadge status={application.status} />
          </span>
        }
        actions={
          can(user, 'application.delete') ? (
            <ApiAction
              endpoint={`/api/admin/applications/${application.id}`}
              method="DELETE"
              success="Application archived"
              redirectTo="/admin/admissions"
              confirm={{
                title: 'Archive this application?',
                description:
                  'It disappears from the list and the status checker. The audit log keeps a record of the change.',
                confirmLabel: 'Archive',
              }}
            >
              Archive
            </ApiAction>
          ) : null
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="flex flex-col gap-4">
          <Card as="section" aria-labelledby="applicant-heading">
            <h2 id="applicant-heading" className="text-fg mb-4 text-lg font-semibold">
              Applicant
            </h2>
            <dl className="grid gap-4 sm:grid-cols-3">
              <Detail
                label="Full name"
                value={[application.firstName, application.middleName, application.lastName]
                  .filter(Boolean)
                  .join(' ')}
              />
              <Detail label="Sex" value={application.gender === 'FEMALE' ? 'Female' : 'Male'} />
              <Detail label="Date of birth" value={formatDate(application.dateOfBirth)} />
              <Detail label="Class applied for" value={CLASS_LEVEL_LABEL[application.entryLevel]} />
              <Detail label="Stream" value={STREAM_LABEL[application.preferredStream]} />
              <Detail label="State of origin" value={application.stateOfOrigin} />
              <Detail label="Current school" value={application.previousSchool} />
              <Detail label="Class there" value={application.lastClassCompleted} />
              <Detail label="Heard about us" value={application.howHeard} />
            </dl>
            {application.medicalNotes ? (
              <div className="bg-warning-soft mt-4 rounded-md p-4">
                <p className="text-fg text-sm font-semibold">Medical or learning needs</p>
                <p className="text-muted mt-1 text-sm whitespace-pre-line">
                  {application.medicalNotes}
                </p>
              </div>
            ) : null}
          </Card>

          <Card as="section" aria-labelledby="guardian-heading">
            <h2 id="guardian-heading" className="text-fg mb-4 text-lg font-semibold">
              Parent or guardian
            </h2>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Detail
                label="Name"
                value={`${application.guardianName} (${application.guardianRelationship})`}
              />
              <Detail
                label="Phone"
                value={
                  <a
                    href={`tel:${application.guardianPhone.replace(/\s/g, '')}`}
                    className="text-accent-text underline-offset-2 hover:underline"
                  >
                    {application.guardianPhone}
                  </a>
                }
              />
              <Detail
                label="Email"
                value={
                  <a
                    href={`mailto:${application.guardianEmail}`}
                    className="text-accent-text underline-offset-2 hover:underline"
                  >
                    {application.guardianEmail}
                  </a>
                }
              />
              <Detail label="Address" value={application.address} />
            </dl>
          </Card>

          {application.reviewerNotes ? (
            <Card as="section" aria-labelledby="notes-heading">
              <h2 id="notes-heading" className="text-fg mb-2 text-lg font-semibold">
                Staff notes
              </h2>
              <p className="text-muted text-sm whitespace-pre-line">{application.reviewerNotes}</p>
            </Card>
          ) : null}
        </div>

        <div className="flex flex-col gap-4">
          {can(user, 'application.update') ? (
            <Card holo as="section" aria-labelledby="status-heading">
              <h2 id="status-heading" className="text-fg mb-4 text-lg font-semibold">
                Next step
              </h2>
              <StatusUpdateForm
                applicationId={application.id}
                current={application.status}
                examDate={dateToLagosLocal(application.examDate)}
              />
            </Card>
          ) : null}

          <Card as="section" aria-labelledby="progress-heading" className="flex flex-col gap-3">
            <h2 id="progress-heading" className="text-fg text-lg font-semibold">
              Fees, booking and documents
            </h2>
            <dl className="flex flex-col gap-2 text-sm">
              {extras.feeKobo > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-subtle">Application fee</dt>
                  <dd>
                    {extras.application?.applicationFeePaidAt ? (
                      <Badge tone="success">
                        Paid {formatDate(extras.application.applicationFeePaidAt)}
                      </Badge>
                    ) : (
                      <Badge tone="warning">{formatNaira(extras.feeKobo)} unpaid</Badge>
                    )}
                  </dd>
                </div>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <dt className="text-subtle">Assessment</dt>
                <dd className="text-fg">
                  {extras.application?.slot
                    ? `${formatDateTime(extras.application.slot.startsAt)}, ${extras.application.slot.location}`
                    : 'Not booked'}
                </dd>
              </div>
              {application.status === 'OFFERED' || application.status === 'ADMITTED' ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-subtle">Offer</dt>
                  <dd className="flex items-center gap-2">
                    {extras.application?.offerAcceptedAt ? (
                      <Badge tone="success">
                        Accepted {formatDate(extras.application.offerAcceptedAt)}
                      </Badge>
                    ) : (
                      <Badge tone="neutral">Awaiting acceptance</Badge>
                    )}
                    <Link
                      href={`/admin/admissions/${application.id}/offer-letter`}
                      className="text-accent-text inline-flex min-h-11 items-center gap-1 underline-offset-2 hover:underline"
                    >
                      <FileText aria-hidden size={16} strokeWidth={1.75} /> Letter
                    </Link>
                  </dd>
                </div>
              ) : null}
            </dl>
            {extras.documents.length > 0 ? (
              <ul className="flex flex-col gap-1">
                {extras.documents.map((document) => (
                  <li key={document.id}>
                    <a
                      href={`/api/admin/files/${document.id}`}
                      className="text-accent-text inline-flex min-h-11 items-center gap-2 text-sm underline-offset-2 hover:underline"
                    >
                      <Download aria-hidden size={16} strokeWidth={1.75} />
                      {DOCUMENT_PURPOSES[document.purpose as keyof typeof DOCUMENT_PURPOSES] ??
                        'Document'}{' '}
                      · {Math.ceil(document.sizeBytes / 1024)} KB
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted text-sm">No documents uploaded yet.</p>
            )}
            {extras.application?.payments.length ? (
              <p className="text-muted text-sm">
                Receipts:{' '}
                {extras.application.payments.map((payment) => payment.receiptNumber).join(', ')}
              </p>
            ) : null}
          </Card>

          {application.student ? (
            <Card as="section">
              <h2 className="text-fg mb-2 text-lg font-semibold">Enrolled</h2>
              <p className="text-muted text-sm">
                Admission number{' '}
                {can(user, 'student.read') ? (
                  <Link
                    href={`/admin/students/${application.student.id}`}
                    className="text-accent-text font-semibold underline-offset-2 hover:underline"
                  >
                    {application.student.admissionNumber}
                  </Link>
                ) : (
                  <span className="text-fg font-semibold">
                    {application.student.admissionNumber}
                  </span>
                )}
              </p>
            </Card>
          ) : canEnroll ? (
            <Card as="section" aria-labelledby="enroll-heading">
              <h2 id="enroll-heading" className="text-fg mb-1 text-lg font-semibold">
                Enrol
              </h2>
              <p className="text-muted mb-4 text-sm">
                Creates the student record and a temporary portal password.
              </p>
              <EnrollPanel applicationId={application.id} classes={classes} />
            </Card>
          ) : null}

          <Card as="section" aria-labelledby="history-heading">
            <h2 id="history-heading" className="text-fg mb-4 text-lg font-semibold">
              History
            </h2>
            <ol className="flex flex-col gap-4">
              {application.events.map((event) => (
                <li key={event.id} className="flex gap-3">
                  <CircleDot
                    aria-hidden
                    size={16}
                    strokeWidth={1.75}
                    className="text-accent-text mt-1 shrink-0"
                  />
                  <div className="text-sm">
                    <p className="text-fg font-medium">
                      {APPLICATION_STATUS_LABEL[event.toStatus]}
                    </p>
                    <p className="text-subtle">
                      {formatDateTime(event.createdAt)}
                      {event.actor
                        ? ` · ${event.actor.firstName} ${event.actor.lastName}`
                        : ' · Online form'}
                    </p>
                    {event.note ? <p className="text-muted mt-1">{event.note}</p> : null}
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
