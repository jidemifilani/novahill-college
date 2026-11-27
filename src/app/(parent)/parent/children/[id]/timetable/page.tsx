import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CalendarRange } from 'lucide-react';

import { TimetableView } from '@/components/teaching/timetable-view';
import { EmptyState } from '@/components/ui/feedback';
import { Card, Eyebrow } from '@/components/ui/surface';
import { requireParentOfPage } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { listChildrenForParent } from '@/server/parent-service';
import { getTimetable } from '@/server/timetable-service';

export const metadata: Metadata = { title: 'Timetable' };

export default async function ChildTimetablePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const guardian = await requireParentOfPage(id);
  const child = (await listChildrenForParent(guardian)).find((entry) => entry.id === id);
  if (!child) notFound();
  const cells = child.classId ? await getTimetable(child.classId) : [];
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href={`/parent/children/${id}`}
          transitionTypes={['nav-back']}
          className="text-muted hover:text-fg inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium"
        >
          <ArrowLeft aria-hidden size={16} strokeWidth={1.75} /> {child.firstName}
        </Link>
        <Eyebrow>{child.class?.name ?? 'Timetable'}</Eyebrow>
        <h1 className="text-headline text-fg">{child.firstName}&apos;s timetable</h1>
      </div>
      {cells.length === 0 ? (
        <Card>
          <EmptyState icon={CalendarRange} title="No timetable yet">
            The class timetable appears here once the school publishes it.
          </EmptyState>
        </Card>
      ) : (
        <TimetableView cells={cells} caption={`${child.class?.name ?? 'Class'} weekly timetable`} />
      )}
    </div>
  );
}
