import 'server-only';

import { z } from 'zod';

import { NotFoundError, ValidationError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { assertCan } from '@/lib/rbac/guard';
import { PERIODS, SCHOOL_DAYS } from '@/lib/timetable';

import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Class timetables (recommendation 38). One save replaces a class's whole
 * week, and a teacher cannot be booked into two classes in the same period.
 */

export type TimetableCell = {
  dayOfWeek: number;
  period: number;
  subjectId: string | null;
  subjectName: string | null;
  teacherId: string | null;
  teacherName: string | null;
  label: string | null;
  room: string | null;
};

/** Read by staff, students and parents alike: timetables are not personal data. */
export const getTimetable = async (classId: string): Promise<TimetableCell[]> => {
  const slots = await db.timetableSlot.findMany({
    where: { classId },
    include: { subject: { select: { name: true } } },
  });
  const teacherIds = [...new Set(slots.map((slot) => slot.teacherId).filter(Boolean))] as string[];
  const teachers = teacherIds.length
    ? await db.user.findMany({
        where: { id: { in: teacherIds } },
        select: { id: true, firstName: true, lastName: true },
      })
    : [];
  const teacherName = new Map(
    teachers.map((teacher) => [teacher.id, `${teacher.firstName} ${teacher.lastName}`]),
  );
  return slots.map((slot) => ({
    dayOfWeek: slot.dayOfWeek,
    period: slot.period,
    subjectId: slot.subjectId,
    subjectName: slot.subject?.name ?? null,
    teacherId: slot.teacherId,
    teacherName: slot.teacherId ? (teacherName.get(slot.teacherId) ?? null) : null,
    label: slot.label,
    room: slot.room,
  }));
};

const DAY_NUMBERS = SCHOOL_DAYS.map(([day]) => day) as number[];
const PERIOD_NUMBERS = PERIODS.map((entry) => entry.period) as number[];

const saveSchema = z.object({
  classId: z.uuid(),
  slots: z
    .array(
      z.object({
        dayOfWeek: z
          .number()
          .int()
          .refine((day) => DAY_NUMBERS.includes(day)),
        period: z
          .number()
          .int()
          .refine((period) => PERIOD_NUMBERS.includes(period)),
        subjectId: z.union([z.uuid(), z.literal(''), z.null()]).transform((value) => value || null),
        teacherId: z.union([z.uuid(), z.literal(''), z.null()]).transform((value) => value || null),
        label: z
          .string()
          .trim()
          .max(40)
          .optional()
          .transform((value) => value || null),
        room: z
          .string()
          .trim()
          .max(40)
          .optional()
          .transform((value) => value || null),
      }),
    )
    .max(DAY_NUMBERS.length * PERIOD_NUMBERS.length),
});

export const saveTimetable = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'timetable.manage');
  const data = parseWith(saveSchema, input);
  const filled = data.slots.filter((slot) => slot.subjectId || slot.label);

  const schoolClass = await db.schoolClass.findUnique({
    where: { id: data.classId },
    select: { name: true },
  });
  if (!schoolClass) throw new NotFoundError('Class');

  // Clash check: the same teacher, same day and period, in another class.
  const withTeacher = filled.filter((slot) => slot.teacherId);
  if (withTeacher.length > 0) {
    const clashes = await db.timetableSlot.findMany({
      where: {
        classId: { not: data.classId },
        OR: withTeacher.map((slot) => ({
          teacherId: slot.teacherId,
          dayOfWeek: slot.dayOfWeek,
          period: slot.period,
        })),
      },
      include: { subject: { select: { name: true } } },
    });
    if (clashes.length > 0) {
      const classNames = new Map(
        (
          await db.schoolClass.findMany({
            where: { id: { in: clashes.map((clash) => clash.classId) } },
            select: { id: true, name: true },
          })
        ).map((item) => [item.id, item.name]),
      );
      throw new ValidationError(
        clashes.slice(0, 10).map((clash) => ({
          path: `d${clash.dayOfWeek}p${clash.period}`,
          message: `${SCHOOL_DAYS.find(([day]) => day === clash.dayOfWeek)?.[1]} period ${clash.period}: that teacher already has ${classNames.get(clash.classId) ?? 'another class'}${clash.subject ? ` (${clash.subject.name})` : ''}.`,
        })),
        'A teacher is booked twice. Change the highlighted periods.',
      );
    }
  }

  await db.$transaction(async (tx) => {
    await tx.timetableSlot.deleteMany({ where: { classId: data.classId } });
    if (filled.length > 0) {
      await tx.timetableSlot.createMany({
        data: filled.map((slot) => ({ ...slot, classId: data.classId })),
      });
    }
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'Timetable',
        entityId: data.classId,
        entityLabel: schoolClass.name,
        after: { periods: filled.length },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
  return { periods: filled.length };
};
