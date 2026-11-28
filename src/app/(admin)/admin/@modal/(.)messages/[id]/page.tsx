import { Mail, Phone } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { MessageStatusBadge } from '@/components/admin/status-badges';
import { buttonClasses } from '@/components/ui/button';
import { RoutePanel } from '@/components/ui/route-panel';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { MESSAGE_TOPIC_LABEL } from '@/lib/labels';
import { can } from '@/lib/rbac/guard';
import { formatDateTime } from '@/lib/utils';
import { getMessage } from '@/server/message-service';

import { MessageForm } from '../../../messages/[id]/message-form';

/** A message opened from the inbox, read and handled without leaving the list. */
export default async function MessagePanel({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('message.read');
  const { id } = await params;
  if (!isUuid(id)) return null;
  let message;
  try {
    message = await getMessage(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) return null;
    throw error;
  }
  const replySubject = encodeURIComponent(`Re: ${message.subject}`);

  return (
    <RoutePanel
      path={`/admin/messages/${message.id}`}
      title={message.subject}
      description={`${MESSAGE_TOPIC_LABEL[message.topic]} · ${formatDateTime(message.createdAt)}`}
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-fg flex items-center gap-2 font-semibold">
              {message.name} <MessageStatusBadge status={message.status} />
            </p>
            <p className="text-muted flex flex-wrap gap-x-4 text-sm">
              <span className="inline-flex items-center gap-1.5 break-all">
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
        {can(user, 'message.update') ? (
          <section
            aria-labelledby="panel-handling"
            className="border-line flex flex-col gap-3 border-t pt-5"
          >
            <h3 id="panel-handling" className="text-fg text-lg font-semibold">
              Handling
            </h3>
            <MessageForm
              id={message.id}
              status={message.status}
              note={message.internalNote ?? ''}
            />
          </section>
        ) : null}
        {can(user, 'message.delete') ? (
          <div>
            <ApiAction
              endpoint={`/api/admin/messages/${message.id}`}
              method="DELETE"
              success="Message archived"
              redirectTo="/admin/messages"
              variant="ghost"
              confirm={{
                title: 'Archive this message?',
                description: 'It is removed from the inbox. The audit log keeps a record.',
                confirmLabel: 'Archive',
              }}
            >
              Archive
            </ApiAction>
          </div>
        ) : null}
      </div>
    </RoutePanel>
  );
}
