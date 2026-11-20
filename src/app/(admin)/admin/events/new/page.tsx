import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/page-header';
import { requireStaffPermission } from '@/lib/auth/guards';

import { EventForm } from '../event-form';

export const metadata: Metadata = { title: 'Add event' };

export default async function NewEventPage() {
  await requireStaffPermission('event.create');
  return (
    <>
      <AdminPageHeader back={{ href: '/admin/events', label: 'Calendar' }} title="Add an event" />
      <EventForm
        defaults={{
          title: '',
          summary: '',
          location: '',
          category: 'ACADEMIC',
          startsAt: '',
          endsAt: '',
          allDay: false,
          isPublished: true,
        }}
      />
    </>
  );
}
