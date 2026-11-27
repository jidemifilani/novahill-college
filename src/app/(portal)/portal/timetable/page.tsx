import type { Metadata } from 'next';
import { CalendarRange } from 'lucide-react';

import { TimetableView } from '@/components/teaching/timetable-view';
import { EmptyState } from '@/components/ui/feedback';
import { Card, Eyebrow } from '@/components/ui/surface';
import { requireStudentPage } from '@/lib/auth/guards';
import { getTimetable } from '@/server/timetable-service';

export const metadata: Metadata = { title: 'Timetable', robots: { index: false } };

export default async function PortalTimetablePage() {
  const student = await requireStudentPage();
  const cells = student.classId ? await getTimetable(student.classId) : [];
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Eyebrow>{student.className ?? 'Timetable'}</Eyebrow>
        <h1 className="text-headline text-fg">My timetable</h1>
      </div>
      {cells.length === 0 ? (
        <Card>
          <EmptyState icon={CalendarRange} title="No timetable yet">
            Your class timetable appears here once the school publishes it.
          </EmptyState>
        </Card>
      ) : (
        <TimetableView cells={cells} caption={`${student.className ?? 'Class'} weekly timetable`} />
      )}
    </div>
  );
}
