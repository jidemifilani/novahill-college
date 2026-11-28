import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FileText, Mail, Phone } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { Card } from '@/components/ui/surface';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { paragraphsOf } from '@/lib/content/fields';
import { isUuid } from '@/lib/ids';
import { formatDateTime } from '@/lib/utils';
import { getJobApplication } from '@/server/careers-service';

import { ApplicationStatusForm } from './status-form';

export const metadata: Metadata = { title: 'Job application' };

export default async function JobApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('career.manage');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let application;
  try {
    application = await getJobApplication(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  return (
    <>
      <AdminPageHeader
        back={{ href: `/admin/careers/${application.job.id}`, label: application.job.title }}
        title={`${application.firstName} ${application.lastName}`}
        description={`${application.reference} · applied ${formatDateTime(application.createdAt)}`}
        actions={
          application.cvFileId ? (
            <a
              href={`/api/admin/files/${application.cvFileId}`}
              className={buttonClasses('primary', 'sm')}
              download
            >
              <FileText aria-hidden size={16} strokeWidth={1.75} /> Download CV
            </a>
          ) : null
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card as="section" aria-labelledby="cover-heading" className="flex flex-col gap-3">
          <h2 id="cover-heading" className="text-fg text-lg font-semibold">
            Cover note
          </h2>
          {paragraphsOf(application.coverNote).map((text) => (
            <p key={text.slice(0, 40)} className="text-fg leading-relaxed">
              {text}
            </p>
          ))}
        </Card>
        <div className="flex flex-col gap-4">
          <Card
            as="section"
            aria-labelledby="candidate-heading"
            className="flex flex-col gap-2 text-sm"
          >
            <h2 id="candidate-heading" className="text-fg text-lg font-semibold">
              Candidate
            </h2>
            <p className="text-fg">{application.qualification}</p>
            <p className="text-muted">{application.experienceYears} years of experience</p>
            <a
              href={`mailto:${application.email}`}
              className="text-accent-text inline-flex min-h-11 items-center gap-2 break-all"
            >
              <Mail aria-hidden size={16} strokeWidth={1.75} /> {application.email}
            </a>
            <a
              href={`tel:${application.phone.replace(/[^+0-9]/g, '')}`}
              className="text-accent-text inline-flex min-h-11 items-center gap-2"
            >
              <Phone aria-hidden size={16} strokeWidth={1.75} /> {application.phone}
            </a>
          </Card>
          <Card as="section" aria-labelledby="decision-heading" className="flex flex-col gap-3">
            <h2 id="decision-heading" className="text-fg text-lg font-semibold">
              Decision
            </h2>
            <ApplicationStatusForm
              id={application.id}
              status={application.status}
              notes={application.staffNotes ?? ''}
            />
          </Card>
        </div>
      </div>
    </>
  );
}
