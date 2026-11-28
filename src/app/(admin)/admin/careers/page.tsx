import type { Metadata } from 'next';
import Link from 'next/link';
import { BriefcaseBusiness, Plus } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { JOB_STATUS_LABEL, JOB_TYPE_LABEL } from '@/lib/labels';
import { formatDate } from '@/lib/utils';
import { listJobsForStaff } from '@/server/careers-service';

export const metadata: Metadata = { title: 'Careers' };

const STATUS_TONE = { DRAFT: 'neutral', OPEN: 'success', CLOSED: 'warning' } as const;

export default async function CareersAdminPage() {
  const user = await requireStaffPermission('career.manage');
  const jobs = await listJobsForStaff(actorFromUser(user));

  return (
    <>
      <AdminPageHeader
        title="Careers"
        description="Vacancies on the public careers page, and the applications they receive. CVs open only for staff with this permission."
        actions={
          <Link href="/admin/careers/new" className={buttonClasses('primary', 'sm')}>
            <Plus aria-hidden size={16} strokeWidth={1.75} /> New vacancy
          </Link>
        }
      />
      {jobs.length === 0 ? (
        <Card>
          <EmptyState
            icon={BriefcaseBusiness}
            title="No vacancies yet"
            action={
              <Link href="/admin/careers/new" className={buttonClasses('primary', 'md')}>
                Advertise a vacancy
              </Link>
            }
          >
            Advertise a post here and it appears on the careers page with an online application
            form.
          </EmptyState>
        </Card>
      ) : (
        <Table caption="Vacancies">
          <thead>
            <tr>
              <Th>Vacancy</Th>
              <Th>Status</Th>
              <Th>Closes</Th>
              <Th>Applications</Th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => (
              <Tr key={job.id}>
                <Td>
                  <Link
                    href={`/admin/careers/${job.id}`}
                    className="text-fg hover:text-accent-text font-medium underline-offset-2 hover:underline"
                  >
                    {job.title}
                  </Link>
                  <span className="text-muted block text-xs">
                    {job.department} · {JOB_TYPE_LABEL[job.type]}
                  </span>
                </Td>
                <Td>
                  <Badge tone={STATUS_TONE[job.status]}>{JOB_STATUS_LABEL[job.status]}</Badge>
                </Td>
                <Td className="text-muted whitespace-nowrap">
                  {job.closesOn ? formatDate(job.closesOn) : 'Until filled'}
                </Td>
                <Td className="tabular-nums">
                  {job.applicationCount}
                  {job.newCount > 0 ? (
                    <Badge tone="accent" className="ml-2">
                      {job.newCount} new
                    </Badge>
                  ) : null}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
