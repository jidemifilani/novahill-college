import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ExternalLink, Inbox } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { dateToIso } from '@/lib/dates';
import { isUuid } from '@/lib/ids';
import { JOB_APPLICATION_STATUS_LABEL } from '@/lib/labels';
import { formatDate } from '@/lib/utils';
import { getJobForStaff } from '@/server/careers-service';

import { JobForm } from '../job-form';

export const metadata: Metadata = { title: 'Vacancy' };

const APPLICATION_TONE = {
  NEW: 'accent',
  SHORTLISTED: 'gold',
  INTERVIEW: 'gold',
  OFFERED: 'success',
  REJECTED: 'neutral',
  WITHDRAWN: 'neutral',
} as const;

export default async function JobAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('career.manage');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let job;
  try {
    job = await getJobForStaff(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/careers', label: 'Careers' }}
        title={job.title}
        description={`${job.applications.length} application(s)`}
        actions={
          <>
            {job.status === 'OPEN' ? (
              <Link
                href={`/careers/${job.slug}`}
                target="_blank"
                className={buttonClasses('secondary', 'sm')}
              >
                <ExternalLink aria-hidden size={16} strokeWidth={1.75} /> View on the website
              </Link>
            ) : null}
            <ApiAction
              endpoint={`/api/admin/careers/${job.id}`}
              method="DELETE"
              success="Vacancy removed"
              redirectTo="/admin/careers"
              variant="ghost"
              confirm={{
                title: 'Remove this vacancy?',
                description:
                  'It leaves the careers page and this list. Applications already received are kept until the retention clean-up removes them.',
                confirmLabel: 'Remove vacancy',
                tone: 'danger',
              }}
            >
              Remove
            </ApiAction>
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <JobForm
          jobId={job.id}
          defaults={{
            title: job.title,
            department: job.department,
            type: job.type,
            summary: job.summary,
            description: job.description,
            requirements: job.requirements,
            salaryNote: job.salaryNote ?? '',
            closesOn: job.closesOn ? dateToIso(job.closesOn) : '',
            status: job.status,
          }}
        />
        <section aria-labelledby="applications-heading" className="flex flex-col gap-3">
          <h2 id="applications-heading" className="text-title text-fg">
            Applications
          </h2>
          {job.applications.length === 0 ? (
            <Card>
              <EmptyState icon={Inbox} title="No applications yet">
                Applications sent from the careers page appear here, newest first.
              </EmptyState>
            </Card>
          ) : (
            <Table caption="Applications for this vacancy">
              <thead>
                <tr>
                  <Th>Candidate</Th>
                  <Th>Experience</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {job.applications.map((application) => (
                  <Tr key={application.id}>
                    <Td>
                      <Link
                        href={`/admin/careers/applications/${application.id}`}
                        className="text-fg hover:text-accent-text font-medium underline-offset-2 hover:underline"
                      >
                        {application.firstName} {application.lastName}
                      </Link>
                      <span className="text-muted block text-xs">
                        {application.reference} · {formatDate(application.createdAt)}
                      </span>
                    </Td>
                    <Td className="text-muted text-sm">
                      {application.experienceYears} yrs · {application.qualification}
                    </Td>
                    <Td>
                      <Badge tone={APPLICATION_TONE[application.status]}>
                        {JOB_APPLICATION_STATUS_LABEL[application.status]}
                      </Badge>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </section>
      </div>
    </>
  );
}
