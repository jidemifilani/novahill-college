import { FileText, Mail, Phone } from 'lucide-react';

import { buttonClasses } from '@/components/ui/button';
import { RoutePanel } from '@/components/ui/route-panel';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { paragraphsOf } from '@/lib/content/fields';
import { isUuid } from '@/lib/ids';
import { formatDateTime } from '@/lib/utils';
import { getJobApplication } from '@/server/careers-service';

import { ApplicationStatusForm } from '../../../../careers/applications/[id]/status-form';

/** One candidate, opened from the vacancy's list, so staff can go through them in turn. */
export default async function ApplicationPanel({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('career.manage');
  const { id } = await params;
  if (!isUuid(id)) return null;
  let application;
  try {
    application = await getJobApplication(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) return null;
    throw error;
  }

  return (
    <RoutePanel
      path={`/admin/careers/applications/${application.id}`}
      title={`${application.firstName} ${application.lastName}`}
      description={`${application.reference} · ${application.job.title} · ${formatDateTime(application.createdAt)}`}
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap gap-2">
          {application.cvFileId ? (
            <a
              href={`/api/admin/files/${application.cvFileId}`}
              className={buttonClasses('primary', 'sm')}
              download
            >
              <FileText aria-hidden size={16} strokeWidth={1.75} /> Download CV
            </a>
          ) : null}
          <a href={`mailto:${application.email}`} className={buttonClasses('secondary', 'sm')}>
            <Mail aria-hidden size={16} strokeWidth={1.75} /> Email
          </a>
          <a
            href={`tel:${application.phone.replace(/[^+0-9]/g, '')}`}
            className={buttonClasses('secondary', 'sm')}
          >
            <Phone aria-hidden size={16} strokeWidth={1.75} /> {application.phone}
          </a>
        </div>
        <p className="text-muted text-sm">
          {application.qualification} · {application.experienceYears} years of experience
        </p>
        <div className="flex flex-col gap-3">
          {paragraphsOf(application.coverNote).map((text) => (
            <p key={text.slice(0, 40)} className="text-fg leading-relaxed">
              {text}
            </p>
          ))}
        </div>
        <section
          aria-labelledby="panel-decision"
          className="border-line flex flex-col gap-3 border-t pt-5"
        >
          <h3 id="panel-decision" className="text-fg text-lg font-semibold">
            Decision
          </h3>
          <ApplicationStatusForm
            id={application.id}
            status={application.status}
            notes={application.staffNotes ?? ''}
          />
        </section>
      </div>
    </RoutePanel>
  );
}
