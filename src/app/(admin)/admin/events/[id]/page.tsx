import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { dateToLagosLocal } from '@/lib/dates';
import { isUuid } from '@/lib/ids';
import { can } from '@/lib/rbac/guard';
import { getEventForEdit } from '@/server/content-service';

import { EventForm } from '../event-form';

export const metadata: Metadata = { title: 'Edit event' };

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('event.read');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let event;
  try {
    event = await getEventForEdit(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/events', label: 'Calendar' }}
        title={event.title}
        actions={
          can(user, 'event.delete') ? (
            <ApiAction
              endpoint={`/api/admin/events/${event.id}`}
              method="DELETE"
              success="Event removed"
              redirectTo="/admin/events"
              confirm={{
                title: 'Remove this event?',
                description: 'It disappears from the public calendar.',
                confirmLabel: 'Remove',
              }}
            >
              Remove
            </ApiAction>
          ) : null
        }
      />
      {can(user, 'event.update') ? (
        <EventForm
          eventId={event.id}
          defaults={{
            title: event.title,
            summary: event.summary,
            location: event.location,
            category: event.category,
            startsAt: dateToLagosLocal(event.startsAt),
            endsAt: dateToLagosLocal(event.endsAt),
            allDay: event.allDay,
            isPublished: event.isPublished,
          }}
        />
      ) : (
        <p className="text-muted">Your role can view events but not edit them.</p>
      )}
    </>
  );
}
