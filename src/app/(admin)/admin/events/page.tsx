import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarDays, Plus } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { EVENT_CATEGORY_LABEL } from '@/lib/labels';
import { can } from '@/lib/rbac/guard';
import { formatDateTime, formatDate } from '@/lib/utils';
import { listAllEvents } from '@/server/content-service';

export const metadata: Metadata = { title: 'Calendar' };

export default async function AdminEventsPage() {
  const user = await requireStaffPermission('event.read');
  const events = await listAllEvents(actorFromUser(user));
  const now = new Date();

  return (
    <>
      <AdminPageHeader
        title="Calendar"
        description="Term dates and events on the public calendar."
        actions={
          can(user, 'event.create') ? (
            <Link href="/admin/events/new" className={buttonClasses('primary', 'sm')}>
              <Plus aria-hidden size={16} strokeWidth={1.75} /> Add event
            </Link>
          ) : null
        }
      />
      {events.length === 0 ? (
        <Card>
          <EmptyState icon={CalendarDays} title="The calendar is empty">
            Add term dates first: resumption, mid-term break and the end of term.
          </EmptyState>
        </Card>
      ) : (
        <Table caption="Calendar events">
          <thead>
            <tr>
              <Th>Event</Th>
              <Th>When</Th>
              <Th>Category</Th>
              <Th>Visibility</Th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <Tr
                key={event.id}
                className={
                  event.startsAt < now && (!event.endsAt || event.endsAt < now)
                    ? 'opacity-70'
                    : undefined
                }
              >
                <Td>
                  <Link
                    href={`/admin/events/${event.id}`}
                    className="text-accent-text underline-offset-2 hover:underline"
                  >
                    {event.title}
                  </Link>
                  <span className="text-subtle block text-xs">{event.location}</span>
                </Td>
                <Td className="text-muted">
                  {event.allDay ? formatDate(event.startsAt) : formatDateTime(event.startsAt)}
                </Td>
                <Td className="text-muted">{EVENT_CATEGORY_LABEL[event.category]}</Td>
                <Td>
                  {event.isPublished ? (
                    <Badge tone="success">Public</Badge>
                  ) : (
                    <Badge tone="neutral">Hidden</Badge>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
