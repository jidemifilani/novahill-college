import 'server-only';

import { z } from 'zod';

import { ForbiddenError, NotFoundError, PreconditionFailedError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { can } from '@/lib/rbac/guard';
import { formatDateLong } from '@/lib/utils';
import type { AttendanceStatus } from '@/generated/prisma/enums';

import { notifyMany, type NotifyJob } from './notifications';
import { getSchoolProfile } from './settings-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * The daily register (recommendation 37). Form teachers mark their own class;
 * attendance.manage covers every class. An absence sends the family one
 * message the same day, and the term's figures flow onto the report card.
 */

export const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const;

/** Lagos calendar date, as YYYY-MM-DD, for "today". */
export const lagosToday = (now = new Date()) =>
  new Date(now.getTime() + 60 * 60 * 1000).toISOString().slice(0, 10);

const isoToDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** Staff outside attendance.manage may correct the last 7 days only. */
const EDIT_WINDOW_DAYS = 7;

export const canMarkClass = async (actor: ServiceActor, classId: string) => {
  if (can(actor, 'attendance.manage')) return true;
  if (!can(actor, 'attendance.mark')) return false;
  return (await db.schoolClass.count({ where: { id: classId, formTeacherId: actor.id } })) > 0;
};

/** Classes this person can take a register for (their form class, or all). */
export const markableClasses = async (actor: ServiceActor) =>
  db.schoolClass.findMany({
    where: can(actor, 'attendance.manage') ? {} : { formTeacherId: actor.id },
    orderBy: [{ level: 'asc' }, { arm: 'asc' }],
    select: { id: true, name: true },
  });

export const getRegister = async (actor: ServiceActor, classId: string, date: string) => {
  if (!(await canMarkClass(actor, classId))) {
    throw new ForbiddenError('You can take the register for your own form class only.');
  }
  const schoolClass = await db.schoolClass.findUnique({
    where: { id: classId },
    select: { name: true },
  });
  if (!schoolClass) throw new NotFoundError('Class');
  const [students, marks] = await Promise.all([
    db.student.findMany({
      where: { classId, deletedAt: null, status: 'ACTIVE' },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      select: { id: true, firstName: true, lastName: true, admissionNumber: true },
    }),
    db.attendanceRecord.findMany({ where: { classId, date: isoToDate(date) } }),
  ]);
  const byStudent = new Map(marks.map((mark) => [mark.studentId, mark]));
  const today = lagosToday();
  const age = (isoToDate(today).getTime() - isoToDate(date).getTime()) / 86_400_000;
  return {
    className: schoolClass.name,
    date,
    taken: marks.length > 0,
    editable: date <= today && (can(actor, 'attendance.manage') || age <= EDIT_WINDOW_DAYS),
    rows: students.map((student) => ({
      studentId: student.id,
      name: `${student.lastName}, ${student.firstName}`,
      admissionNumber: student.admissionNumber,
      status: (byStudent.get(student.id)?.status ?? null) as AttendanceStatus | null,
      note: byStudent.get(student.id)?.note ?? '',
    })),
  };
};

const registerSchema = z.object({
  classId: z.uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date.'),
  marks: z
    .array(
      z.object({
        studentId: z.uuid(),
        status: z.enum(ATTENDANCE_STATUSES),
        note: z.string().trim().max(200).optional(),
      }),
    )
    .min(1, 'Mark at least one student.')
    .max(100),
});

export const saveRegister = async (actor: ServiceActor, input: unknown) => {
  const data = parseWith(registerSchema, input);
  if (!(await canMarkClass(actor, data.classId))) {
    throw new ForbiddenError('You can take the register for your own form class only.');
  }
  const register = await getRegister(actor, data.classId, data.date);
  if (!register.editable) {
    throw new PreconditionFailedError(
      data.date > lagosToday()
        ? 'The register cannot be taken for a future date.'
        : `Registers older than ${EDIT_WINDOW_DAYS} days can only be corrected by the exams office.`,
    );
  }
  const members = new Set(register.rows.map((row) => row.studentId));
  const date = isoToDate(data.date);
  const counts = { PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0 };

  await db.$transaction(async (tx) => {
    for (const mark of data.marks) {
      if (!members.has(mark.studentId)) continue;
      counts[mark.status] += 1;
      await tx.attendanceRecord.upsert({
        where: { studentId_date: { studentId: mark.studentId, date } },
        create: {
          studentId: mark.studentId,
          classId: data.classId,
          date,
          status: mark.status,
          note: mark.note || null,
          markedById: actor.id,
        },
        // A changed mark clears the "family told" flag only when it becomes an absence.
        update: { status: mark.status, note: mark.note || null, markedById: actor.id },
      });
    }
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'ATTENDANCE_MARKED',
        entityType: 'Attendance',
        entityId: data.classId,
        entityLabel: `${register.className}, ${data.date}`,
        after: counts,
        ...auditContextFor(actor),
      },
      tx,
    );
  });
  return { ...counts, isToday: data.date === lagosToday() };
};

/**
 * Tells families about today's absences, once each. Only same-day absences
 * are sent: a correction made days later would alarm rather than help.
 */
export const notifyAbsences = async (classId: string, date: string) => {
  if (date !== lagosToday()) return 0;
  const absent = await db.attendanceRecord.findMany({
    where: { classId, date: isoToDate(date), status: 'ABSENT', notifiedAt: null },
    include: {
      student: {
        select: {
          firstName: true,
          lastName: true,
          guardianName: true,
          guardianPhone: true,
          guardianEmail: true,
          guardians: {
            where: { guardian: { deletedAt: null } },
            select: {
              guardian: {
                select: { firstName: true, email: true, phone: true, preferredChannel: true },
              },
            },
          },
        },
      },
    },
  });
  if (absent.length === 0) return 0;
  const school = await getSchoolProfile();
  const when = formatDateLong(isoToDate(date));
  const jobs = absent.flatMap((record): NotifyJob[] => {
    const student = `${record.student.firstName} ${record.student.lastName}`;
    const subject = { type: 'Attendance', id: record.id };
    const linked = record.student.guardians.map((entry) => entry.guardian);
    if (linked.length > 0) {
      return linked.map((guardian) => ({
        recipient: {
          name: guardian.firstName,
          email: guardian.email,
          phone: guardian.phone,
          preferred: guardian.preferredChannel,
        },
        params: { guardian: guardian.firstName, student, date: when, phone: school.phone },
        subject,
      }));
    }
    return [
      {
        recipient: {
          name: record.student.guardianName,
          email: record.student.guardianEmail,
          phone: record.student.guardianPhone,
        },
        params: { guardian: record.student.guardianName, student, date: when, phone: school.phone },
        subject,
      },
    ];
  });
  await notifyMany(jobs, 'absence_alert');
  await db.attendanceRecord.updateMany({
    where: { id: { in: absent.map((record) => record.id) } },
    data: { notifiedAt: new Date() },
  });
  return absent.length;
};

/** Present, late, absent and excused days for one student over a date range. */
export const attendanceSummary = async (studentId: string, from: Date, to: Date) => {
  const rows = await db.attendanceRecord.groupBy({
    by: ['status'],
    where: { studentId, date: { gte: from, lte: to } },
    _count: { _all: true },
  });
  const count = (status: AttendanceStatus) =>
    rows.find((row) => row.status === status)?._count._all ?? 0;
  const present = count('PRESENT');
  const late = count('LATE');
  const absent = count('ABSENT');
  const excused = count('EXCUSED');
  const days = present + late + absent + excused;
  return {
    days,
    present,
    late,
    absent,
    excused,
    rate: days ? Math.round(((present + late) / days) * 100) : null,
  };
};

/** Today's absences across the school, for the office. */
export const todaysAbsences = async (actor: ServiceActor) => {
  if (!can(actor, 'attendance.manage'))
    throw new ForbiddenError('This view is for the exams office.');
  const date = isoToDate(lagosToday());
  const [absences, classes, marked] = await Promise.all([
    db.attendanceRecord.findMany({
      where: { date, status: { in: ['ABSENT', 'LATE'] } },
      orderBy: [{ status: 'asc' }],
      include: {
        student: {
          select: {
            firstName: true,
            lastName: true,
            admissionNumber: true,
            class: { select: { name: true } },
          },
        },
      },
    }),
    db.schoolClass.findMany({
      select: { id: true, name: true },
      orderBy: [{ level: 'asc' }, { arm: 'asc' }],
    }),
    db.attendanceRecord.groupBy({ by: ['classId'], where: { date }, _count: { _all: true } }),
  ]);
  const markedIds = new Set(marked.map((row) => row.classId));
  return {
    absences,
    notTaken: classes.filter((schoolClass) => !markedIds.has(schoolClass.id)),
  };
};
