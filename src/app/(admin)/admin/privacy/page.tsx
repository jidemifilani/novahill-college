import type { Metadata } from 'next';
import Link from 'next/link';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { Card, Stat } from '@/components/ui/surface';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { formatDate, formatDateTime } from '@/lib/utils';
import { getOperations } from '@/server/operations-service';
import { lastRetentionRun, previewRetention } from '@/server/privacy-service';

export const metadata: Metadata = { title: 'Privacy and retention' };

const readCount = (value: unknown, key: string): number => {
  if (typeof value !== 'object' || value === null) return 0;
  const entry = (value as Record<string, unknown>)[key];
  return typeof entry === 'number' ? entry : 0;
};

export default async function PrivacyAdminPage() {
  const user = await requireStaffPermission('privacy.manage');
  const actor = actorFromUser(user);
  const [preview, last, ops] = await Promise.all([
    previewRetention(actor),
    lastRetentionRun(),
    getOperations(),
  ]);
  const pending =
    preview.applications +
    preview.messages +
    preview.whatsAppChats +
    preview.jobApplications +
    preview.alumni;

  return (
    <>
      <AdminPageHeader
        title="Privacy and retention"
        description={
          <>
            Personal data is kept only as long as it is needed, under the Nigeria Data Protection
            Act 2023. The clean-up runs every night. Change the periods and the named contact in{' '}
            <Link href="/admin/settings" className="text-accent-text underline">
              School settings
            </Link>
            .
          </>
        }
        actions={
          <ApiAction
            endpoint="/api/admin/privacy/run"
            success="Clean-up finished"
            variant="primary"
            confirm={{
              title: 'Run the clean-up now?',
              description:
                pending > 0
                  ? `${preview.applications} application(s) will be anonymised; ${preview.messages} message(s), ${preview.whatsAppChats} WhatsApp chat(s), ${preview.jobApplications} job application(s) and ${preview.alumni} unapproved alumni sign-up(s) deleted. This cannot be undone.`
                  : 'Nothing is old enough to remove yet. Expired sessions and old sign-in records will still be cleared.',
              confirmLabel: 'Run clean-up',
              tone: pending > 0 ? 'danger' : 'primary',
            }}
          >
            Run clean-up now
          </ApiAction>
        }
      />
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <h2 className="text-fg font-semibold">Applications</h2>
          <Stat label="Due for anonymising" value={String(preview.applications)} />
          <p className="text-muted text-sm">
            Applications that never led to enrolment are anonymised{' '}
            {preview.applicationRetentionMonths} months after they were made: anything from before{' '}
            {formatDate(preview.applicationCutoff)}. Level, stream, outcome and source stay for
            statistics.
          </p>
        </Card>
        <Card className="flex flex-col gap-3">
          <h2 className="text-fg font-semibold">Contact messages</h2>
          <Stat label="Due for deletion" value={String(preview.messages)} />
          <p className="text-muted text-sm">
            Messages are deleted {preview.messageRetentionMonths} months after they arrive: anything
            from before {formatDate(preview.messageCutoff)}.
          </p>
        </Card>
        <Card className="flex flex-col gap-3">
          <h2 className="text-fg font-semibold">WhatsApp chats</h2>
          <Stat label="Due for deletion" value={String(preview.whatsAppChats)} />
          <p className="text-muted text-sm">
            A chat is deleted {preview.messageRetentionMonths} months after its last message. What
            the bot tells a parent about their child is never stored in it.
          </p>
        </Card>
        <Card className="flex flex-col gap-3">
          <h2 className="text-fg font-semibold">Job applications</h2>
          <Stat label="Due for deletion" value={String(preview.jobApplications)} />
          <p className="text-muted text-sm">
            Applications (with CVs) from candidates who were not offered the post are deleted{' '}
            {preview.applicationRetentionMonths} months after they arrive.
          </p>
        </Card>
        <Card className="flex flex-col gap-3">
          <h2 className="text-fg font-semibold">Alumni sign-ups</h2>
          <Stat label="Due for deletion" value={String(preview.alumni)} />
          <p className="text-muted text-sm">
            Sign-ups that were never approved are deleted {preview.messageRetentionMonths} months
            after they arrive. Safeguarding records are never removed automatically.
          </p>
        </Card>
        <Card className="flex flex-col gap-2 md:col-span-2">
          <h2 className="text-fg font-semibold">Last run</h2>
          {last ? (
            <p className="text-muted text-sm">
              {formatDateTime(last.createdAt)} · {last.entityLabel} by {last.actorLabel}.{' '}
              {readCount(last.after, 'applicationsAnonymised')} application(s) anonymised,{' '}
              {readCount(last.after, 'messagesDeleted')} message(s) deleted,{' '}
              {readCount(last.after, 'jobApplicationsDeleted')} job application(s) deleted,{' '}
              {readCount(last.after, 'sessionsDeleted')} old session(s) cleared.
            </p>
          ) : (
            <p className="text-muted text-sm">
              The clean-up has not run yet. It needs CRON_SECRET in the deployment to run nightly.
            </p>
          )}
          <p className="text-muted text-sm">
            Data requests go to {ops.dpoName} at {ops.dpoEmail}, as the privacy notice says.
          </p>
        </Card>
      </div>
    </>
  );
}
