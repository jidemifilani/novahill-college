import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Mail, Phone } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { MessageStatusBadge } from '@/components/admin/status-badges';
import { buttonClasses } from '@/components/ui/button';
import { Card } from '@/components/ui/surface';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { MESSAGE_TOPIC_LABEL } from '@/lib/labels';
import { can } from '@/lib/rbac/guard';
import { formatDateTime } from '@/lib/utils';
import { getMessage } from '@/server/message-service';

import { MessageForm } from './message-form';

export const metadata: Metadata = { title: 'Message' };

export default async function MessagePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('message.read');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let message;
  try {
    message = await getMessage(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const replySubject = encodeURIComponent(`Re: ${message.subject}`);

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/messages', label: 'All messages' }}
        title={message.subject}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {MESSAGE_TOPIC_LABEL[message.topic]} · {formatDateTime(message.createdAt)}{' '}
            <MessageStatusBadge status={message.status} />
          </span>
        }
        actions={
          can(user, 'message.delete') ? (
            <ApiAction
              endpoint={`/api/admin/messages/${message.id}`}
              method="DELETE"
              success="Message archived"
              redirectTo="/admin/messages"
              confirm={{
                title: 'Archive this message?',
                description: 'It is removed from the inbox. The audit log keeps a record.',
                confirmLabel: 'Archive',
              }}
            >
              Archive
            </ApiAction>
          ) : null
        }
      />
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card as="article" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-fg font-semibold">{message.name}</p>
              <p className="text-muted flex flex-wrap gap-x-4 text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <Mail aria-hidden size={16} strokeWidth={1.75} /> {message.email}
                </span>
                {message.phone ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone aria-hidden size={16} strokeWidth={1.75} /> {message.phone}
                  </span>
                ) : null}
              </p>
            </div>
            <a
              href={`mailto:${message.email}?subject=${replySubject}`}
              className={buttonClasses('primary', 'sm')}
            >
              Reply by email
            </a>
          </div>
          <p className="text-fg leading-relaxed whitespace-pre-line">{message.body}</p>
        </Card>
        {can(user, 'message.update') ? (
          <Card as="section" aria-labelledby="handling-heading">
            <h2 id="handling-heading" className="text-fg mb-4 text-lg font-semibold">
              Handling
            </h2>
            {message.handledBy ? (
              <p className="text-subtle mb-4 text-sm">
                Last updated by {message.handledBy.firstName} {message.handledBy.lastName},{' '}
                {formatDateTime(message.handledAt)}
              </p>
            ) : null}
            <MessageForm
              id={message.id}
              status={message.status}
              note={message.internalNote ?? ''}
            />
          </Card>
        ) : null}
      </div>
    </>
  );
}
