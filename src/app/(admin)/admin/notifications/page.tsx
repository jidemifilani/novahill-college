import type { Metadata } from 'next';
import Link from 'next/link';
import { Send } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card, Stat } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { can } from '@/lib/rbac/guard';
import { cn, formatDateTime } from '@/lib/utils';
import { listNotifications } from '@/server/notification-admin-service';

import { TestMessageForm } from './test-form';

export const metadata: Metadata = { title: 'Notifications' };

const CHANNEL_LABEL: Record<string, string> = { WHATSAPP: 'WhatsApp', SMS: 'SMS', EMAIL: 'Email' };
const STATUS_TONE: Record<string, 'success' | 'neutral' | 'warning' | 'danger'> = {
  SENT: 'success',
  LOGGED: 'neutral',
  SKIPPED: 'warning',
  FAILED: 'danger',
};
const TEMPLATE_LABEL: Record<string, string> = {
  application_received: 'Application received',
  assessment_scheduled: 'Assessment scheduled',
  offer_made: 'Offer made',
  results_published: 'Report card ready',
  absence_alert: 'Absence alert',
  fee_reminder: 'Fee reminder',
  payment_received: 'Payment received',
  result_pin: 'Result PIN',
  result_pin_fees: 'Free result PIN (fees paid)',
  test_message: 'Test message',
};
const MODE_LABEL: Record<string, string> = {
  cloud: 'Sending',
  termii: 'Sending',
  smtp: 'Sending',
  log: 'Log only',
  off: 'Off',
};

const FilterLink = ({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) => (
  <Link
    href={href}
    aria-current={active ? 'page' : undefined}
    className={cn(
      'inline-flex min-h-11 items-center rounded-md px-3 text-sm',
      active ? 'bg-accent-soft text-fg font-semibold' : 'text-muted hover:text-fg',
    )}
  >
    {children}
  </Link>
);

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ channel?: string; status?: string }>;
}) {
  const user = await requireStaffPermission('notification.read');
  const filters = await searchParams;
  const { rows, lastWeek, channels } = await listNotifications(actorFromUser(user), filters);
  const query = (next: Record<string, string | undefined>) => {
    const params = new URLSearchParams(
      Object.entries({ ...filters, ...next }).filter((entry): entry is [string, string] =>
        Boolean(entry[1]),
      ),
    );
    const text = params.toString();
    return text ? `/admin/notifications?${text}` : '/admin/notifications';
  };

  return (
    <>
      <AdminPageHeader
        title="Notifications"
        description="Every WhatsApp, SMS and email the school sent to families, newest first. Phone numbers and addresses are partly hidden."
      />
      <div className="mb-4 grid gap-4 md:grid-cols-[1fr_1.4fr]">
        <Card className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label="Sent (7 days)" value={String(lastWeek.SENT ?? 0)} />
          <Stat label="Failed" value={String(lastWeek.FAILED ?? 0)} />
          <Stat label="Skipped" value={String(lastWeek.SKIPPED ?? 0)} />
          <Stat label="Logged only" value={String(lastWeek.LOGGED ?? 0)} />
        </Card>
        <Card className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2 text-sm">
            <span className="text-muted">Channels:</span>
            <Badge tone={channels.whatsapp === 'cloud' ? 'success' : 'neutral'}>
              WhatsApp: {MODE_LABEL[channels.whatsapp]}
            </Badge>
            <Badge tone={channels.sms === 'termii' ? 'success' : 'neutral'}>
              SMS: {MODE_LABEL[channels.sms]}
            </Badge>
            <Badge tone={channels.email === 'smtp' ? 'success' : 'neutral'}>
              Email: {MODE_LABEL[channels.email]}
            </Badge>
          </div>
          {can(user, 'setting.update') ? <TestMessageForm /> : null}
        </Card>
      </div>
      <nav aria-label="Filter notifications" className="mb-3 flex flex-wrap gap-1">
        <FilterLink href={query({ channel: undefined })} active={!filters.channel}>
          All channels
        </FilterLink>
        {['WHATSAPP', 'SMS', 'EMAIL'].map((channel) => (
          <FilterLink key={channel} href={query({ channel })} active={filters.channel === channel}>
            {CHANNEL_LABEL[channel]}
          </FilterLink>
        ))}
        <span className="text-line mx-1 self-center" aria-hidden>
          |
        </span>
        <FilterLink href={query({ status: undefined })} active={!filters.status}>
          Any result
        </FilterLink>
        <FilterLink href={query({ status: 'FAILED' })} active={filters.status === 'FAILED'}>
          Failed only
        </FilterLink>
      </nav>
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={Send} title="Nothing sent yet">
            Messages appear here when the school sends application updates, report-card alerts,
            absence alerts and fee reminders.
          </EmptyState>
        </Card>
      ) : (
        <Table caption="Notifications sent, newest first">
          <thead>
            <tr>
              <Th>When</Th>
              <Th>Message</Th>
              <Th>Channel</Th>
              <Th>To</Th>
              <Th>Result</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Tr key={row.id}>
                <Td className="text-muted whitespace-nowrap tabular-nums">
                  {formatDateTime(row.createdAt)}
                </Td>
                <Td>{TEMPLATE_LABEL[row.template] ?? row.template}</Td>
                <Td>{CHANNEL_LABEL[row.channel]}</Td>
                <Td className="text-muted tabular-nums">{row.recipient}</Td>
                <Td>
                  <Badge tone={STATUS_TONE[row.status] ?? 'neutral'}>
                    {row.status.toLowerCase()}
                  </Badge>
                  {row.error ? <p className="text-subtle mt-1 text-xs">{row.error}</p> : null}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
