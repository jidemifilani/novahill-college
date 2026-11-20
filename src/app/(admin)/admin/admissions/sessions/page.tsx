import type { Metadata } from 'next';
import { CalendarClock } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { dateToLagosLocal } from '@/lib/dates';
import { CLASS_LEVEL_LABEL } from '@/lib/labels';
import { can } from '@/lib/rbac/guard';
import { formatDateTime } from '@/lib/utils';
import { listAssessmentSlots, nextAssessmentSaturday } from '@/server/applicant-service';

import { SlotDialog } from './slot-form';

export const metadata: Metadata = { title: 'Assessment sessions' };

/** Entrance-assessment sessions parents book online (recommendation 29). */
export default async function AssessmentSessionsPage() {
  const user = await requireStaffPermission('application.read');
  const slots = await listAssessmentSlots(actorFromUser(user));
  const canEdit = can(user, 'application.update');
  const nextSaturday = nextAssessmentSaturday();

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/admissions', label: 'Admissions' }}
        title="Assessment sessions"
        description="Parents book a session from their application page. A full or closed session disappears from the list; capacity is enforced even when two parents book at the same moment."
        actions={
          canEdit ? (
            <SlotDialog
              defaults={{
                startsAt: dateToLagosLocal(nextSaturday),
                durationMinutes: 120,
                location: 'Main hall',
                capacity: 40,
                entryLevels: [],
                isOpen: true,
              }}
            />
          ) : null
        }
      />
      {slots.length === 0 ? (
        <Card>
          <EmptyState icon={CalendarClock} title="No sessions yet">
            Add the dates you will run the entrance assessment. Families are told by email and
            WhatsApp when they book.
          </EmptyState>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {slots.map((slot) => {
            const past = slot.isPast;
            const full = slot.applications.length >= slot.capacity;
            return (
              <li key={slot.id}>
                <Card className={past ? 'opacity-70' : undefined}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-fg font-semibold">{formatDateTime(slot.startsAt)}</h2>
                        {past ? (
                          <Badge tone="neutral">Past</Badge>
                        ) : !slot.isOpen ? (
                          <Badge tone="neutral">Closed</Badge>
                        ) : full ? (
                          <Badge tone="warning">Full</Badge>
                        ) : (
                          <Badge tone="success">Open</Badge>
                        )}
                      </div>
                      <p className="text-muted text-sm">
                        {slot.location} · {slot.durationMinutes} minutes ·{' '}
                        {slot.entryLevels.length
                          ? slot.entryLevels.map((level) => CLASS_LEVEL_LABEL[level]).join(', ')
                          : 'Any class'}
                      </p>
                      <p className="text-fg text-sm font-medium tabular-nums">
                        {slot.applications.length} of {slot.capacity} places booked
                      </p>
                      {slot.applications.length > 0 ? (
                        <p className="text-muted text-sm">
                          {slot.applications
                            .map((app) => `${app.firstName} ${app.lastName} (${app.reference})`)
                            .join(', ')}
                        </p>
                      ) : null}
                    </div>
                    {canEdit && !past ? (
                      <SlotDialog
                        slotId={slot.id}
                        defaults={{
                          startsAt: dateToLagosLocal(slot.startsAt),
                          durationMinutes: slot.durationMinutes,
                          location: slot.location,
                          capacity: slot.capacity,
                          entryLevels: slot.entryLevels,
                          isOpen: slot.isOpen,
                        }}
                      />
                    ) : null}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
