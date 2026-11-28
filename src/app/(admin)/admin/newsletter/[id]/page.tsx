import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { InlineAlert } from '@/components/ui/feedback';
import { Card } from '@/components/ui/surface';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { formatDate, formatDateTime } from '@/lib/utils';
import {
  choosablePosts,
  getIssue,
  newsletterRecipients,
  renderIssue,
} from '@/server/newsletter-service';

import { IssueForm } from '../issue-form';
import { SendButton } from './send-button';

export const metadata: Metadata = { title: 'Newsletter' };

export default async function IssuePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('newsletter.manage');
  const actor = actorFromUser(user);
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let issue;
  try {
    issue = await getIssue(actor, id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const [posts, preview, audience] = await Promise.all([
    choosablePosts(actor),
    renderIssue(issue, user.email),
    newsletterRecipients(),
  ]);
  const remaining =
    issue.status === 'SENDING' ? issue.recipientCount - issue.sentCount - issue.failedCount : 0;

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/newsletter', label: 'Newsletter' }}
        title={issue.subject}
        description={
          issue.status === 'SENT'
            ? `Sent ${formatDateTime(issue.sentAt)} to ${issue.sentCount} of ${issue.recipientCount}`
            : issue.status === 'SENDING'
              ? `Sending stopped part way: ${issue.sentCount} sent`
              : `Draft · will go to ${audience.emails.length} people`
        }
        actions={
          issue.status === 'DRAFT' ? (
            <ApiAction
              endpoint={`/api/admin/newsletter/${issue.id}`}
              method="DELETE"
              success="Draft deleted"
              redirectTo="/admin/newsletter"
              variant="ghost"
              confirm={{
                title: 'Delete this draft?',
                description: 'It has not been sent to anyone.',
                confirmLabel: 'Delete draft',
                tone: 'danger',
              }}
            >
              Delete
            </ApiAction>
          ) : null
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
        <div className="flex flex-col gap-4">
          {issue.status === 'DRAFT' ? (
            <IssueForm
              issueId={issue.id}
              posts={posts.map((post) => ({
                id: post.id,
                title: post.title,
                date: formatDate(post.publishedAt),
              }))}
              defaults={{ subject: issue.subject, intro: issue.intro, postIds: issue.postIds }}
            />
          ) : (
            <InlineAlert tone="info" title="This newsletter has been sent" live={false}>
              A sent newsletter cannot change. Start a new one for the next term.
            </InlineAlert>
          )}
          {issue.status !== 'SENT' ? (
            <Card as="section" aria-labelledby="send-heading" className="flex flex-col gap-3">
              <h2 id="send-heading" className="text-fg text-lg font-semibold">
                Send
              </h2>
              <p className="text-muted text-sm">
                Save any changes first. Send yourself a test to {user.email}, check it on your
                phone, then send it to everyone.
              </p>
              <div className="flex flex-wrap gap-2">
                <ApiAction
                  endpoint={`/api/admin/newsletter/${issue.id}/test`}
                  success={`Test sent to ${user.email}`}
                >
                  Send me a test
                </ApiAction>
                <SendButton
                  issueId={issue.id}
                  label={
                    issue.status === 'SENDING'
                      ? `Carry on sending (${remaining} left)`
                      : `Send to ${audience.emails.length} people`
                  }
                  audience={audience.emails.length}
                />
              </div>
            </Card>
          ) : null}
        </div>
        <section aria-labelledby="preview-heading" className="flex flex-col gap-3">
          <h2 id="preview-heading" className="text-title text-fg">
            Preview
          </h2>
          <iframe
            title="Newsletter preview"
            srcDoc={preview.html}
            sandbox=""
            className="border-line h-[720px] w-full rounded-xl border bg-white"
          />
        </section>
      </div>
    </>
  );
}
