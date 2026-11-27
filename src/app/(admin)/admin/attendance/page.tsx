import type { Metadata } from 'next';
import Link from 'next/link';
import { ClipboardCheck } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { actorFromUser } from '@/lib/auth/actor';
import { requireAnyStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { can } from '@/lib/rbac/guard';
import { cn, formatDateLong } from '@/lib/utils';
import {
  getRegister,
  lagosToday,
  markableClasses,
  todaysAbsences,
} from '@/server/attendance-service';

import { RegisterForm } from './register-form';

export const metadata: Metadata = { title: 'Attendance' };

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ classId?: string; date?: string }>;
}) {
  const user = await requireAnyStaffPermission('attendance.mark', 'attendance.manage');
  const actor = actorFromUser(user);
  const query = await searchParams;
  const today = lagosToday();
  const date = query.date && /^\d{4}-\d{2}-\d{2}$/.test(query.date) ? query.date : today;
  const classes = await markableClasses(actor);
  const classId = query.classId && isUuid(query.classId) ? query.classId : classes[0]?.id;
  const [register, overview] = await Promise.all([
    classId && classes.some((item) => item.id === classId)
      ? getRegister(actor, classId, date)
      : null,
    can(user, 'attendance.manage') && date === today ? todaysAbsences(actor) : null,
  ]);

  return (
    <>
      <AdminPageHeader
        title="Attendance"
        description={`${formatDateLong(new Date(`${date}T12:00:00Z`))}. Families of absent students get a WhatsApp or SMS the same day.`}
      />
      {classes.length === 0 ? (
        <Card>
          <EmptyState icon={ClipboardCheck} title="No form class">
            You are not the form teacher of any class. The exams office assigns form teachers under
            Classes &amp; subjects.
          </EmptyState>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          <form className="flex flex-wrap items-end gap-3" action="/admin/attendance">
            {classes.length > 1 ? (
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="text-fg font-medium">Class</span>
                <select
                  name="classId"
                  defaultValue={classId}
                  className="border-line-strong bg-canvas-raised text-fg min-h-11 rounded-md border px-3"
                >
                  {classes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <input type="hidden" name="classId" value={classId} />
            )}
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-fg font-medium">Date</span>
              <input
                type="date"
                name="date"
                defaultValue={date}
                max={today}
                className="border-line-strong bg-canvas-raised text-fg min-h-11 rounded-md border px-3"
              />
            </label>
            <button
              type="submit"
              className="glass press text-fg min-h-11 rounded-md px-4 text-sm font-semibold"
            >
              Open register
            </button>
          </form>

          {overview ? (
            <Card className="flex flex-col gap-2">
              <h2 className="text-fg font-semibold">Across the school today</h2>
              <p className="text-muted text-sm">
                {overview.absences.filter((row) => row.status === 'ABSENT').length} absent,{' '}
                {overview.absences.filter((row) => row.status === 'LATE').length} late.
                {overview.notTaken.length > 0
                  ? ` Registers not taken yet: ${overview.notTaken.map((item) => item.name).join(', ')}.`
                  : ' Every register has been taken.'}
              </p>
              <div className="flex flex-wrap gap-1">
                {overview.notTaken.map((item) => (
                  <Link
                    key={item.id}
                    href={`/admin/attendance?classId=${item.id}`}
                    className="text-accent-text inline-flex min-h-11 items-center px-1 text-sm underline-offset-2 hover:underline"
                  >
                    {item.name}
                  </Link>
                ))}
              </div>
            </Card>
          ) : null}

          {register ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-title text-fg">{register.className}</h2>
                <Badge tone={register.taken ? 'success' : 'warning'}>
                  {register.taken ? 'Taken' : 'Not taken yet'}
                </Badge>
              </div>
              {register.rows.length === 0 ? (
                <Card>
                  <EmptyState icon={ClipboardCheck} title="No students in this class" />
                </Card>
              ) : (
                <RegisterForm
                  key={`${classId}-${date}`}
                  classId={classId!}
                  date={date}
                  rows={register.rows}
                  editable={register.editable}
                />
              )}
            </>
          ) : null}
        </div>
      )}
      <p className={cn('text-subtle mt-6 text-xs')}>
        Registers can be corrected for up to seven days; older changes go through the exams office.
      </p>
    </>
  );
}
