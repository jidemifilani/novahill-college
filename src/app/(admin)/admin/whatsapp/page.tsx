import type { Metadata } from 'next';
import Link from 'next/link';
import { FlaskConical, MessagesSquare, Settings } from 'lucide-react';

import { FilterPills } from '@/components/admin/list-tools';
import { AdminPageHeader } from '@/components/admin/page-header';
import { AutoRefresh } from '@/components/admin/whatsapp/auto-refresh';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState, InlineAlert } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { Pagination, Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { can } from '@/lib/rbac/guard';
import { formatDateTime } from '@/lib/utils';
import { clip } from '@/lib/whatsapp/text';
import { listChats } from '@/server/whatsapp/chats';
import { getWhatsAppConfig } from '@/server/whatsapp/config';

export const metadata: Metadata = { title: 'WhatsApp' };

const PAGE_SIZE = 25;

/** People -> WhatsApp: every conversation, with the people waiting for staff first. */
export default async function WhatsAppInboxPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; page?: string }>;
}) {
  const user = await requireStaffPermission('whatsapp.reply');
  const params = await searchParams;
  const view = ['waiting', 'staff'].find((value) => value === params.view);
  const page = Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1);
  const [{ items, total, waiting }, config] = await Promise.all([
    listChats(actorFromUser(user), { view, page, pageSize: PAGE_SIZE }),
    getWhatsAppConfig(),
  ]);
  const mayConfigure = can(user, 'whatsapp.configure');

  return (
    <>
      <AdminPageHeader
        title="WhatsApp"
        description="The bot answers families on WhatsApp. When someone asks for a person, the chat waits here for you."
        actions={
          <>
            <Link href="/admin/whatsapp/try" className={buttonClasses('secondary', 'sm')}>
              <FlaskConical aria-hidden size={16} strokeWidth={1.75} /> Try the bot
            </Link>
            {mayConfigure ? (
              <Link href="/admin/whatsapp/settings" className={buttonClasses('secondary', 'sm')}>
                <Settings aria-hidden size={16} strokeWidth={1.75} /> Settings
              </Link>
            ) : null}
          </>
        }
      />
      <AutoRefresh seconds={20} />
      <div className="mb-6 flex flex-col gap-4">
        {config.connection.mode === 'off' ? (
          <InlineAlert tone="info" title="WhatsApp is not connected yet" live={false}>
            {mayConfigure
              ? 'Follow the steps under Settings to connect the school’s number. You can try the bot without it.'
              : 'A Super Admin connects the school’s number under Settings. You can try the bot without it.'}
          </InlineAlert>
        ) : !config.bot.enabled ? (
          <InlineAlert tone="warning" title="The bot is switched off" live={false}>
            Every message waits here for a member of staff.
          </InlineAlert>
        ) : null}
        <FilterPills
          label="Filter chats"
          active={view}
          options={[
            { value: undefined, label: 'All', href: '/admin/whatsapp' },
            {
              value: 'waiting',
              label: 'Waiting for staff',
              href: '/admin/whatsapp?view=waiting',
              count: waiting,
            },
            { value: 'staff', label: 'With staff', href: '/admin/whatsapp?view=staff' },
          ]}
        />
      </div>
      {items.length === 0 ? (
        <Card>
          <EmptyState
            icon={MessagesSquare}
            title={view === 'waiting' ? 'Nobody is waiting' : 'No chats yet'}
          >
            {view === 'waiting'
              ? 'Chats appear here when someone asks for a person or the bot cannot help.'
              : 'Conversations appear here as soon as someone writes to the school on WhatsApp.'}
          </EmptyState>
        </Card>
      ) : (
        <Table caption="WhatsApp chats">
          <thead>
            <tr>
              <Th>Who</Th>
              <Th>Last message</Th>
              <Th>Status</Th>
              <Th>When</Th>
            </tr>
          </thead>
          <tbody>
            {items.map((chat) => (
              <Tr key={chat.id}>
                <Td className={chat.waitingSince ? 'font-semibold' : undefined}>
                  <Link
                    href={`/admin/whatsapp/${chat.id}`}
                    className="text-accent-text underline-offset-2 hover:underline"
                  >
                    {chat.name}
                  </Link>
                  {chat.unread > 0 ? (
                    <span className="text-muted block text-xs">
                      {chat.unread} new {chat.unread === 1 ? 'message' : 'messages'}
                    </span>
                  ) : null}
                </Td>
                <Td className="text-muted max-w-md">
                  {chat.preview ? clip(chat.preview.body.replace(/\s+/g, ' '), 90) : ''}
                </Td>
                <Td>
                  <span className="flex flex-wrap gap-1.5">
                    {chat.waitingSince ? (
                      <Badge tone="warning">Waiting for staff</Badge>
                    ) : chat.mode === 'STAFF' ? (
                      <Badge tone="neutral">With staff</Badge>
                    ) : (
                      <Badge tone="success">Bot</Badge>
                    )}
                    {chat.connected ? <Badge tone="neutral">Parent connected</Badge> : null}
                  </span>
                </Td>
                <Td className="text-muted">{formatDateTime(chat.lastMessageAt)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      <div className="mt-4">
        <Pagination
          page={page}
          totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
          total={total}
          noun="chats"
          hrefFor={(target) =>
            `/admin/whatsapp?${new URLSearchParams({ ...(view ? { view } : {}), page: String(target) })}`
          }
        />
      </div>
    </>
  );
}
