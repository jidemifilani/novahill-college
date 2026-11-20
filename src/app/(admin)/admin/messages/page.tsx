import type { Metadata } from 'next';
import Link from 'next/link';
import { Inbox } from 'lucide-react';

import { FilterPills } from '@/components/admin/list-tools';
import { AdminPageHeader } from '@/components/admin/page-header';
import { MessageStatusBadge } from '@/components/admin/status-badges';
import { EmptyState } from '@/components/ui/feedback';
import { Card } from '@/components/ui/surface';
import { Pagination, Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { MESSAGE_STATUS_LABEL } from '@/lib/labels';
import { formatDateTime } from '@/lib/utils';
import type { MessageStatus } from '@/generated/prisma/enums';
import { listMessages } from '@/server/message-service';

export const metadata: Metadata = { title: 'Messages' };

const STATUSES = Object.keys(MESSAGE_STATUS_LABEL) as MessageStatus[];

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const user = await requireStaffPermission('message.read');
  const params = await searchParams;
  const status = STATUSES.find((value) => value === params.status);
  const page = Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1);
  const result = await listMessages(actorFromUser(user), { status, page, pageSize: 20 });
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));

  return (
    <>
      <AdminPageHeader
        title="Messages"
        description="Enquiries from the website contact form. Reply by email, then mark them resolved."
      />
      <div className="mb-6">
        <FilterPills
          label="Filter by status"
          active={status}
          options={[
            { value: undefined, label: 'All', href: '/admin/messages' },
            ...STATUSES.map((value) => ({
              value,
              label: MESSAGE_STATUS_LABEL[value],
              href: `/admin/messages?status=${value}`,
            })),
          ]}
        />
      </div>
      {result.items.length === 0 ? (
        <Card>
          <EmptyState icon={Inbox} title={status === 'NEW' ? 'Inbox zero' : 'No messages here'}>
            {status === 'NEW'
              ? 'Every enquiry has been read. New messages appear here as they arrive.'
              : 'Messages sent from the website appear here.'}
          </EmptyState>
        </Card>
      ) : (
        <Table caption="Contact messages">
          <thead>
            <tr>
              <Th>Subject</Th>
              <Th>From</Th>
              <Th>Topic</Th>
              <Th>Status</Th>
              <Th>Received</Th>
            </tr>
          </thead>
          <tbody>
            {result.items.map((message) => (
              <Tr key={message.id}>
                <Td className={message.status === 'NEW' ? 'font-semibold' : undefined}>
                  <Link
                    href={`/admin/messages/${message.id}`}
                    className="text-accent-text underline-offset-2 hover:underline"
                  >
                    {message.subject}
                  </Link>
                </Td>
                <Td>
                  <span className="block">{message.name}</span>
                  <span className="text-subtle text-xs">{message.email}</span>
                </Td>
                <Td className="text-muted">{message.topic}</Td>
                <Td>
                  <MessageStatusBadge status={message.status} />
                </Td>
                <Td className="text-muted">{formatDateTime(message.createdAt)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      <div className="mt-4">
        <Pagination
          page={page}
          totalPages={totalPages}
          total={result.total}
          noun="messages"
          hrefFor={(target) =>
            `/admin/messages?${new URLSearchParams({ ...(status ? { status } : {}), page: String(target) })}`
          }
        />
      </div>
    </>
  );
}
