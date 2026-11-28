import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { IdCard, PencilLine } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { StudentPhoto } from '@/components/admin/student-photo';
import { StudentStatusBadge } from '@/components/admin/status-badges';
import { PrintButton } from '@/components/results/print-button';
import { buttonClasses } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { formatNaira } from '@/lib/money';
import { can } from '@/lib/rbac/guard';
import { formatDate } from '@/lib/utils';
import { getStudentRecord } from '@/server/records-service';
import { getSchoolProfile } from '@/server/settings-service';

export const metadata: Metadata = { title: 'Student record' };

const FEE_TONE = {
  PAID: 'success',
  PART_PAID: 'warning',
  UNPAID: 'danger',
  VOID: 'neutral',
} as const;
const FEE_LABEL = {
  PAID: 'Paid',
  PART_PAID: 'Part paid',
  UNPAID: 'Unpaid',
  VOID: 'Cancelled',
} as const;

const Detail = ({ label, value }: { label: string; value: string | null | undefined }) => (
  <div className="flex flex-col gap-0.5">
    <dt className="text-subtle text-xs font-medium tracking-wide uppercase">{label}</dt>
    <dd className="text-fg">{value?.trim() ? value : '—'}</dd>
  </div>
);

/** The permanent record sheet: everything on one printable page. */
export default async function StudentRecordPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('student.read');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let record;
  try {
    record = await getStudentRecord(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const school = await getSchoolProfile();
  const name = [record.firstName, record.middleName, record.lastName].filter(Boolean).join(' ');
  const archived = record.deletedAt !== null;

  return (
    <>
      <div className="no-print">
        <AdminPageHeader
          back={{ href: '/admin/records', label: 'Student records' }}
          title={name}
          description={
            <span className="flex flex-wrap items-center gap-2">
              <span className="tabular-nums">{record.admissionNumber}</span>
              <StudentStatusBadge status={record.status} />
              {archived ? (
                <Badge tone="neutral">Archived {formatDate(record.deletedAt)}</Badge>
              ) : null}
            </span>
          }
          actions={
            <>
              <PrintButton />
              {!archived ? (
                <Link
                  href={`/admin/records/id-cards?studentId=${record.id}`}
                  className={buttonClasses('secondary', 'sm')}
                >
                  <IdCard aria-hidden size={16} strokeWidth={1.75} /> ID card
                </Link>
              ) : null}
              {!archived && can(user, 'student.update') ? (
                <Link
                  href={`/admin/students/${record.id}`}
                  className={buttonClasses('secondary', 'sm')}
                >
                  <PencilLine aria-hidden size={16} strokeWidth={1.75} /> Edit details
                </Link>
              ) : null}
            </>
          }
        />
      </div>

      <article
        className="print-area flex max-w-5xl flex-col gap-4"
        aria-label={`Record of ${name}`}
      >
        <Card className="print-card flex flex-col gap-5 sm:flex-row">
          <StudentPhoto src={record.photoUrl} name={name} size="lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <div>
              <p className="text-muted text-sm">{school.schoolName}: student record</p>
              <h2 className="text-headline text-fg">{name}</h2>
              <p className="text-muted tabular-nums">
                {record.admissionNumber} · {record.class?.name ?? 'No class now'}
              </p>
            </div>
            <dl className="grid gap-3 sm:grid-cols-3">
              <Detail label="Sex" value={record.gender === 'FEMALE' ? 'Female' : 'Male'} />
              <Detail label="Date of birth" value={formatDate(record.dateOfBirth)} />
              <Detail label="House" value={record.house} />
              <Detail label="State of origin" value={record.stateOfOrigin} />
              <Detail label="LGA" value={record.lga} />
              <Detail label="Religion" value={record.religion} />
            </dl>
          </div>
        </Card>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card
            as="section"
            aria-labelledby="family-heading"
            className="print-card flex flex-col gap-3"
          >
            <h2 id="family-heading" className="text-fg text-lg font-semibold">
              Family and contact
            </h2>
            <dl className="grid gap-3 sm:grid-cols-2">
              <Detail label="Parent or guardian" value={record.guardianName} />
              <Detail label="Phone" value={record.guardianPhone} />
              <Detail label="Email" value={record.guardianEmail} />
              <Detail label="Home address" value={record.address} />
            </dl>
            {record.guardians.length > 0 ? (
              <div className="text-sm">
                <p className="text-subtle mb-1 text-xs font-medium tracking-wide uppercase">
                  Parent portal accounts
                </p>
                <ul className="flex flex-col gap-1">
                  {record.guardians.map((link) => (
                    <li key={link.guardian.email} className="text-fg">
                      {link.guardian.firstName} {link.guardian.lastName} ({link.relationship}) ·{' '}
                      <span className="text-muted break-all">{link.guardian.email}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Card>
          <Card
            as="section"
            aria-labelledby="health-heading"
            className="print-card flex flex-col gap-3"
          >
            <h2 id="health-heading" className="text-fg text-lg font-semibold">
              Health
            </h2>
            <dl className="grid gap-3 sm:grid-cols-2">
              <Detail label="Blood group" value={record.bloodGroup} />
              <Detail label="Genotype" value={record.genotype} />
            </dl>
            <dl>
              <Detail label="Medical notes" value={record.medicalNotes} />
            </dl>
          </Card>
        </div>

        <Card
          as="section"
          aria-labelledby="school-heading"
          className="print-card flex flex-col gap-3"
        >
          <h2 id="school-heading" className="text-fg text-lg font-semibold">
            Time at the school
          </h2>
          <dl className="grid gap-3 sm:grid-cols-4">
            <Detail label="Enrolled" value={formatDate(record.enrolledOn)} />
            <Detail label="Previous school" value={record.previousSchool} />
            <Detail
              label="Application"
              value={record.application ? record.application.reference : 'Added directly'}
            />
            <Detail label="Left" value={record.leftOn ? formatDate(record.leftOn) : null} />
          </dl>
          {record.leavingNote ? (
            <dl>
              <Detail label="Leaving note" value={record.leavingNote} />
            </dl>
          ) : null}
          {record.classHistory.length === 0 ? (
            <p className="text-muted text-sm">No class history recorded yet.</p>
          ) : (
            <Table caption="Class by session">
              <thead>
                <tr>
                  <Th>Session</Th>
                  <Th>Class</Th>
                  <Th>Status that session</Th>
                </tr>
              </thead>
              <tbody>
                {record.classHistory.map((entry) => (
                  <Tr key={entry.session.name}>
                    <Td className="tabular-nums">{entry.session.name}</Td>
                    <Td>{entry.classLabel}</Td>
                    <Td>
                      <StudentStatusBadge status={entry.status} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card
          as="section"
          aria-labelledby="results-heading"
          className="print-card flex flex-col gap-3"
        >
          <h2 id="results-heading" className="text-fg text-lg font-semibold">
            Results, attendance and fees by term
          </h2>
          {record.results.length === 0 ? (
            <p className="text-muted text-sm">No scores recorded yet.</p>
          ) : (
            <Table caption="Term by term">
              <thead>
                <tr>
                  <Th>Term</Th>
                  <Th>Class</Th>
                  <Th>Subjects</Th>
                  <Th>Average</Th>
                  <Th>Attendance</Th>
                  <Th>Fees</Th>
                </tr>
              </thead>
              <tbody>
                {record.results.map((term) => (
                  <Tr key={term.termId}>
                    <Td className="whitespace-nowrap">
                      {can(user, 'result.read') ? (
                        <Link
                          href={`/admin/results/report?studentId=${record.id}&termId=${term.termId}`}
                          className="text-accent-text underline-offset-2 hover:underline"
                        >
                          {term.label}
                        </Link>
                      ) : (
                        term.label
                      )}
                      {term.published ? null : (
                        <span className="text-subtle block text-xs">Not published</span>
                      )}
                    </Td>
                    <Td>{term.className}</Td>
                    <Td className="tabular-nums">{term.subjects}</Td>
                    <Td className="tabular-nums">{term.average ?? '—'}</Td>
                    <Td className="tabular-nums">{term.attendance ?? '—'}</Td>
                    <Td>
                      {term.fees ? (
                        <span className="flex flex-col gap-0.5">
                          <Badge tone={FEE_TONE[term.fees.status]}>
                            {FEE_LABEL[term.fees.status]}
                          </Badge>
                          <span className="text-muted text-xs tabular-nums">
                            {formatNaira(term.fees.paidKobo)} of {formatNaira(term.fees.totalKobo)}
                          </span>
                        </span>
                      ) : (
                        '—'
                      )}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
        <p className="text-subtle text-xs">
          Printed from the {school.schoolName} records system. Record created{' '}
          {formatDate(record.createdAt)}; last changed {formatDate(record.updatedAt)}.
        </p>
      </article>
    </>
  );
}
