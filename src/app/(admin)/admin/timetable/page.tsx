import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarRange } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { TimetableView } from '@/components/teaching/timetable-view';
import { EmptyState } from '@/components/ui/feedback';
import { Card } from '@/components/ui/surface';
import { requireAnyStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { can } from '@/lib/rbac/guard';
import { cn } from '@/lib/utils';
import { listAssignments, listClasses, subjectsForClass } from '@/server/academic-service';
import { getTimetable } from '@/server/timetable-service';
import { listTeachingStaff } from '@/server/user-service';

import { TimetableEditor } from './timetable-editor';

export const metadata: Metadata = { title: 'Timetables' };

/** Recommendation 38: one week per class, shown to students and parents. */
export default async function TimetablePage({
  searchParams,
}: {
  searchParams: Promise<{ classId?: string }>;
}) {
  const user = await requireAnyStaffPermission('timetable.manage', 'academic.read');
  const { classId: requested } = await searchParams;
  const classes = await listClasses();
  const classId = requested && isUuid(requested) ? requested : classes[0]?.id;
  const current = classes.find((item) => item.id === classId);

  if (!current || !classId) {
    return (
      <>
        <AdminPageHeader title="Timetables" />
        <Card>
          <EmptyState icon={CalendarRange} title="No classes yet">
            Create classes under Classes &amp; subjects first.
          </EmptyState>
        </Card>
      </>
    );
  }

  const [cells, subjects, teachers, assignments] = await Promise.all([
    getTimetable(classId),
    subjectsForClass(classId),
    listTeachingStaff(),
    listAssignments({}),
  ]);
  const editable = can(user, 'timetable.manage');
  const suggestedTeacher = Object.fromEntries(
    assignments
      .filter((assignment) => assignment.classId === classId)
      .map((assignment) => [assignment.subjectId, assignment.userId]),
  );

  return (
    <>
      <AdminPageHeader
        title="Timetables"
        description={
          editable
            ? 'Choose a subject for each period; the assigned teacher fills in automatically. A teacher cannot be booked into two classes at once.'
            : 'Class timetables, as students and parents see them.'
        }
      />
      <nav aria-label="Choose a class" className="mb-4 flex flex-wrap gap-1">
        {classes.map((item) => (
          <Link
            key={item.id}
            href={`/admin/timetable?classId=${item.id}`}
            aria-current={item.id === classId ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-11 items-center rounded-md px-3 text-sm',
              item.id === classId
                ? 'bg-accent-soft text-fg font-semibold'
                : 'text-muted hover:text-fg',
            )}
          >
            {item.name}
          </Link>
        ))}
      </nav>
      {editable ? (
        <TimetableEditor
          key={classId}
          classId={classId}
          initial={Object.fromEntries(
            cells.map((cell) => [
              `d${cell.dayOfWeek}p${cell.period}`,
              {
                subjectId: cell.subjectId ?? '',
                teacherId: cell.teacherId ?? '',
                label: cell.label ?? '',
              },
            ]),
          )}
          subjects={subjects.map((subject) => ({ id: subject.id, name: subject.name }))}
          teachers={teachers.map((teacher) => ({
            id: teacher.id,
            name: `${teacher.firstName} ${teacher.lastName}`,
          }))}
          suggestedTeacher={suggestedTeacher}
        />
      ) : (
        <TimetableView cells={cells} caption={`${current.name} weekly timetable`} />
      )}
    </>
  );
}
