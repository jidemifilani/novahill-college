import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { AdminPageHeader } from '@/components/admin/page-header';
import { Badge, Card } from '@/components/ui/surface';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { paragraphsOf } from '@/lib/content/fields';
import { isUuid } from '@/lib/ids';
import { REPORTER_ROLE_LABEL } from '@/lib/labels';
import { formatDateTime } from '@/lib/utils';
import { getConcern } from '@/server/safeguarding-service';

import { ConcernUpdateForm } from './update-form';

export const metadata: Metadata = { title: 'Safeguarding concern', robots: { index: false } };

export default async function ConcernPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('safeguarding.manage');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let concern;
  try {
    concern = await getConcern(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/safeguarding', label: 'Safeguarding' }}
        title={`Concern ${concern.reference}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            Reported {formatDateTime(concern.createdAt)}
            {concern.urgent ? <Badge tone="danger">Urgent</Badge> : null}
          </span>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card as="section" aria-labelledby="concern-heading" className="flex flex-col gap-4">
          <h2 id="concern-heading" className="text-fg text-lg font-semibold">
            What was reported
          </h2>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-subtle">From</dt>
              <dd className="text-fg">{REPORTER_ROLE_LABEL[concern.reporterRole]}</dd>
            </div>
            <div>
              <dt className="text-subtle">About</dt>
              <dd className="text-fg">{concern.aboutName ?? 'Not given'}</dd>
            </div>
            <div>
              <dt className="text-subtle">Name</dt>
              <dd className="text-fg">
                {concern.anonymous ? 'Anonymous' : (concern.reporterName ?? 'Not given')}
              </dd>
            </div>
            <div>
              <dt className="text-subtle">Contact</dt>
              <dd className="text-fg break-all">
                {concern.anonymous ? 'None (anonymous)' : (concern.reporterContact ?? 'Not given')}
              </dd>
            </div>
          </dl>
          <div className="border-line flex flex-col gap-3 border-t pt-4">
            {paragraphsOf(concern.concern).map((text) => (
              <p key={text.slice(0, 40)} className="text-fg leading-relaxed whitespace-pre-line">
                {text}
              </p>
            ))}
          </div>
        </Card>
        <Card as="section" aria-labelledby="action-heading" className="flex flex-col gap-3">
          <h2 id="action-heading" className="text-fg text-lg font-semibold">
            Action taken
          </h2>
          {concern.handler ? (
            <p className="text-muted text-sm">
              Last updated by {concern.handler}
              {concern.closedAt ? `; closed ${formatDateTime(concern.closedAt)}` : ''}.
            </p>
          ) : null}
          <ConcernUpdateForm
            id={concern.id}
            status={concern.status}
            notes={concern.actionNotes ?? ''}
          />
        </Card>
      </div>
    </>
  );
}
