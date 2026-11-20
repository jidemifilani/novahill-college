import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { StudentStatusBadge } from '@/components/admin/status-badges';
import { Card } from '@/components/ui/surface';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { dateToIso } from '@/lib/dates';
import { isUuid } from '@/lib/ids';
import { can } from '@/lib/rbac/guard';
import { formatDate, formatDateTime } from '@/lib/utils';
import { listClasses } from '@/server/academic-service';
import { listPublishedTermsForStudent } from '@/server/result-service';
import { getStudent } from '@/server/student-service';

import { StudentForm } from '../student-form';
import { StudentPasswordReset } from './student-account-actions';

export const metadata: Metadata = { title: 'Student' };

export default async function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('student.read');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let student;
  try {
    student = await getStudent(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const [classes, terms] = await Promise.all([listClasses(), listPublishedTermsForStudent(id)]);

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/students', label: 'All students' }}
        title={`${student.firstName} ${student.lastName}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums">{student.admissionNumber}</span> ·{' '}
            {student.class?.name ?? 'Not placed'}
            <StudentStatusBadge status={student.status} />
          </span>
        }
        actions={
          can(user, 'student.delete') ? (
            <ApiAction
              endpoint={`/api/admin/students/${student.id}`}
              method="DELETE"
              success="Student archived"
              redirectTo="/admin/students"
              confirm={{
                title: 'Archive this student?',
                description:
                  'The record leaves the register and portal access ends. Scores are kept for transcripts, and the audit log records the change.',
                confirmLabel: 'Archive student',
              }}
            >
              Archive
            </ApiAction>
          ) : null
        }
      />
      <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <StudentForm
          studentId={student.id}
          canSave={can(user, 'student.update')}
          classes={classes.map((item) => ({ id: item.id, name: item.name }))}
          defaults={{
            firstName: student.firstName,
            middleName: student.middleName ?? '',
            lastName: student.lastName,
            gender: student.gender,
            dateOfBirth: dateToIso(student.dateOfBirth),
            classId: student.classId ?? '',
            status: student.status,
            house: student.house ?? '',
            guardianName: student.guardianName,
            guardianPhone: student.guardianPhone,
            guardianEmail: student.guardianEmail ?? '',
            address: student.address ?? '',
          }}
        />
        <div className="flex flex-col gap-4">
          <Card as="section" aria-labelledby="portal-heading" className="flex flex-col gap-3">
            <h2 id="portal-heading" className="text-fg text-lg font-semibold">
              Portal access
            </h2>
            <dl className="text-sm">
              <dt className="text-subtle">Last sign-in</dt>
              <dd className="text-fg mb-2">
                {student.lastLoginAt ? formatDateTime(student.lastLoginAt) : 'Never signed in'}
              </dd>
              <dt className="text-subtle">Password</dt>
              <dd className="text-fg">
                {!student.hasPassword
                  ? 'Not issued yet'
                  : student.mustChangePassword
                    ? 'Temporary, not yet changed'
                    : 'Set by the student'}
              </dd>
            </dl>
            {can(user, 'student.reset_password') ? (
              <StudentPasswordReset studentId={student.id} />
            ) : null}
          </Card>
          <Card as="section" aria-labelledby="reports-heading">
            <h2 id="reports-heading" className="text-fg mb-3 text-lg font-semibold">
              Published reports
            </h2>
            {terms.length === 0 ? (
              <p className="text-muted text-sm">No published results yet.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {terms.map((term) => (
                  <li key={term.termId}>
                    {can(user, 'result.read') ? (
                      <Link
                        href={`/admin/results/report?studentId=${student.id}&termId=${term.termId}`}
                        className="text-accent-text inline-flex min-h-11 items-center text-sm underline-offset-2 hover:underline"
                      >
                        {term.label}
                      </Link>
                    ) : (
                      <span className="text-fg text-sm">{term.label}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {student.application ? (
            <Card as="section">
              <h2 className="text-fg mb-1 text-lg font-semibold">Admission</h2>
              <p className="text-muted text-sm">
                Enrolled {formatDate(student.enrolledOn)} from application{' '}
                {can(user, 'application.read') ? (
                  <Link
                    href={`/admin/admissions/${student.application.id}`}
                    className="text-accent-text underline-offset-2 hover:underline"
                  >
                    {student.application.reference}
                  </Link>
                ) : (
                  student.application.reference
                )}
              </p>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
