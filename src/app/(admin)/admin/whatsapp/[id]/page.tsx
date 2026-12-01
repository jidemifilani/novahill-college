import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Lock } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { AutoRefresh } from '@/components/admin/whatsapp/auto-refresh';
import { Bubble, WhatsAppText } from '@/components/admin/whatsapp/whatsapp-text';
import { InlineAlert } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { can } from '@/lib/rbac/guard';
import { formatDateTime } from '@/lib/utils';
import { getChat, REPLY_WINDOW_HOURS, type ChatView } from '@/server/whatsapp/chats';

import { ReplyForm } from './reply-form';

export const metadata: Metadata = { title: 'WhatsApp chat' };

const STATUS: Record<string, string> = {
  SENT: 'Sent',
  DELIVERED: 'Delivered',
  READ: 'Read',
  FAILED: 'Not delivered',
  SKIPPED: 'Not sent: WhatsApp was off',
  LOGGED: 'Development: not sent',
};

const who = (message: ChatView['messages'][number], name: string) =>
  message.author === 'CONTACT'
    ? name
    : message.author === 'STAFF'
      ? (message.by ?? 'A member of staff')
      : message.author === 'AI'
        ? 'Bot (AI answer)'
        : 'Bot';

export default async function WhatsAppChatPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('whatsapp.reply');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let chat: ChatView;
  try {
    chat = await getChat(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const endpoint = `/api/admin/whatsapp/chats/${chat.id}`;

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/whatsapp', label: 'All chats' }}
        title={chat.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {chat.phone ?? 'Phone number not shared'}
            {chat.waitingSince ? (
              <Badge tone="warning">Waiting since {formatDateTime(chat.waitingSince)}</Badge>
            ) : chat.mode === 'STAFF' ? (
              <Badge tone="neutral">With staff</Badge>
            ) : (
              <Badge tone="success">The bot is answering</Badge>
            )}
          </span>
        }
        actions={
          <>
            {chat.mode === 'BOT' ? (
              <ApiAction
                endpoint={endpoint}
                method="PATCH"
                body={{ action: 'take' }}
                success="You have the chat. The bot stays quiet."
              >
                Take over from the bot
              </ApiAction>
            ) : (
              <ApiAction
                endpoint={endpoint}
                method="PATCH"
                body={{ action: 'release' }}
                success="The bot is answering again"
              >
                Hand back to the bot
              </ApiAction>
            )}
            {chat.waitingSince ? (
              <ApiAction
                endpoint={endpoint}
                method="PATCH"
                body={{ action: 'read' }}
                success="Marked as dealt with"
              >
                Mark as dealt with
              </ApiAction>
            ) : null}
            {can(user, 'message.delete') ? (
              <ApiAction
                endpoint={endpoint}
                method="DELETE"
                success="Chat deleted"
                redirectTo="/admin/whatsapp"
                variant="ghost"
                confirm={{
                  title: 'Delete this chat?',
                  description:
                    'Every message is erased from the school’s records and cannot be brought back. The person keeps their copy on WhatsApp.',
                  confirmLabel: 'Delete chat',
                }}
              >
                Delete
              </ApiAction>
            ) : null}
          </>
        }
      />
      <AutoRefresh />
      <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <Card as="section" aria-labelledby="chat-heading" className="flex flex-col gap-4">
          <h2 id="chat-heading" className="sr-only">
            Messages
          </h2>
          <ol aria-live="polite" aria-relevant="additions" className="flex flex-col gap-3">
            {chat.messages.map((message) => (
              <li key={message.id} className="flex flex-col">
                <Bubble
                  side={message.author === 'CONTACT' ? 'contact' : 'school'}
                  who={who(message, chat.name)}
                >
                  {message.isPrivate ? (
                    <p className="text-muted flex items-start gap-2 text-sm">
                      <Lock aria-hidden size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
                      {message.body.replace(/^\[|\]$/g, '')}
                    </p>
                  ) : (
                    <WhatsAppText>{message.body}</WhatsAppText>
                  )}
                  {message.options.length > 0 ? (
                    <p className="text-muted text-sm">
                      Choices: {message.options.map((option) => option.title).join(', ')}
                    </p>
                  ) : null}
                  <p className="text-muted text-xs">
                    {formatDateTime(message.createdAt)}
                    {message.author === 'CONTACT'
                      ? ''
                      : `. ${STATUS[message.status] ?? message.status}`}
                    {message.error ? `: ${message.error}` : ''}
                  </p>
                </Bubble>
              </li>
            ))}
          </ol>
        </Card>
        <div className="flex flex-col gap-4">
          <Card as="section" aria-labelledby="reply-heading" className="flex flex-col gap-4">
            <h2 id="reply-heading" className="text-fg text-lg font-semibold">
              Reply
            </h2>
            {chat.canReply ? (
              <ReplyForm
                id={chat.id}
                until={chat.replyUntil ? formatDateTime(chat.replyUntil) : ''}
              />
            ) : chat.whatsAppOff ? (
              <InlineAlert tone="info" title="WhatsApp is not connected" live={false}>
                Replies can be sent once the school’s number is connected under Settings.
              </InlineAlert>
            ) : (
              <InlineAlert tone="info" title="The reply time has passed" live={false}>
                WhatsApp only delivers replies within {REPLY_WINDOW_HOURS} hours of the
                person&apos;s last message. Please call them, or wait for them to write again.
              </InlineAlert>
            )}
          </Card>
          <Card as="section" aria-labelledby="parent-heading" className="flex flex-col gap-3">
            <h2 id="parent-heading" className="text-fg text-lg font-semibold">
              Parent account
            </h2>
            {chat.parent ? (
              <>
                <p className="text-muted text-sm">
                  {chat.parent.name ? (
                    <>
                      Connected as <span className="text-fg font-medium">{chat.parent.name}</span>
                    </>
                  ) : (
                    'Connected to a parent account'
                  )}{' '}
                  until {formatDateTime(chat.parent.until)}. What the bot tells them about their
                  child is not kept here.
                </p>
                <div>
                  <ApiAction
                    endpoint={endpoint}
                    method="PATCH"
                    body={{ action: 'unlink' }}
                    success="Disconnected"
                    confirm={{
                      title: 'Disconnect this chat?',
                      description:
                        'The bot stops showing a child’s details here until the parent proves who they are again.',
                      confirmLabel: 'Disconnect',
                    }}
                  >
                    Disconnect
                  </ApiAction>
                </div>
              </>
            ) : (
              <p className="text-muted text-sm">
                Not connected. Check who you are talking to before you share anything about a
                student: a name on WhatsApp proves nothing.
              </p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
