import type { Metadata } from 'next';
import Link from 'next/link';
import { Newspaper, Plus } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card, Stat } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { formatDateTime } from '@/lib/utils';
import { listIssues } from '@/server/newsletter-service';

export const metadata: Metadata = { title: 'Newsletter' };

const TONE = { DRAFT: 'neutral', SENDING: 'warning', SENT: 'success' } as const;
const LABEL = { DRAFT: 'Draft', SENDING: 'Sending (unfinished)', SENT: 'Sent' } as const;

export default async function NewsletterAdminPage() {
  const user = await requireStaffPermission('newsletter.manage');
  const { issues, audience } = await listIssues(actorFromUser(user));

  return (
    <>
      <AdminPageHeader
        title="Newsletter"
        description="A termly email built from published news. It goes to parents with a portal account (unless they switch it off) and to confirmed subscribers from the website."
        actions={
          <Link href="/admin/newsletter/new" className={buttonClasses('primary', 'sm')}>
            <Plus aria-hidden size={16} strokeWidth={1.75} /> New newsletter
          </Link>
        }
      />
      <Card className="mb-6 grid grid-cols-3 gap-4">
        <Stat label="Will receive the next issue" value={String(audience.total)} />
        <Stat label="Parents opted in" value={String(audience.parents)} />
        <Stat label="Website subscribers" value={String(audience.subscribers)} />
      </Card>
      {issues.length === 0 ? (
        <Card>
          <EmptyState icon={Newspaper} title="No newsletters yet">
            Write a short introduction, pick this term&apos;s news, send yourself a test, then send
            it to everyone.
          </EmptyState>
        </Card>
      ) : (
        <Table caption="Newsletters">
          <thead>
            <tr>
              <Th>Subject</Th>
              <Th>Status</Th>
              <Th>Sent to</Th>
              <Th>Date</Th>
            </tr>
          </thead>
          <tbody>
            {issues.map((issue) => (
              <Tr key={issue.id}>
                <Td>
                  <Link
                    href={`/admin/newsletter/${issue.id}`}
                    className="text-fg hover:text-accent-text font-medium underline-offset-2 hover:underline"
                  >
                    {issue.subject}
                  </Link>
                </Td>
                <Td>
                  <Badge tone={TONE[issue.status]}>{LABEL[issue.status]}</Badge>
                </Td>
                <Td className="tabular-nums">
                  {issue.status === 'DRAFT' ? '—' : `${issue.sentCount} of ${issue.recipientCount}`}
                  {issue.failedCount > 0 ? (
                    <span className="text-danger block text-xs">{issue.failedCount} failed</span>
                  ) : null}
                </Td>
                <Td className="text-muted whitespace-nowrap">
                  {formatDateTime(issue.sentAt ?? issue.updatedAt)}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
