import 'server-only';

import { ForbiddenError, NotFoundError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { lagosLocalToDate } from '@/lib/dates';
import { assertCan, can } from '@/lib/rbac/guard';
import { homeworkSchema } from '@/lib/validation/teaching';

import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Homework (recommendation 39). Teachers set work for the classes and
 * subjects they are assigned; students and parents see what is due.
 */

const assertTeaches = async (actor: ServiceActor, classId: string, subjectId: string) => {
  assertCan(actor, 'homework.manage');
  if (can(actor, 'result.enter_any')) return;
  const assigned = await db.teachingAssignment.count({
    where: { userId: actor.id, classId, subjectId },
  });
  if (assigned === 0) {
    throw new ForbiddenError('You can set homework only for the classes and subjects you teach.');
  }
};

/** The classes and subjects this person may set homework for. */
export const homeworkTargets = async (actor: ServiceActor) => {
  if (!can(actor, 'homework.manage')) return [];
  if (can(actor, 'result.enter_any')) {
    const classes = await db.schoolClass.findMany({
      select: { id: true, name: true, level: true, stream: true },
    });
    const subjects = await db.subject.findMany({
      select: { id: true, name: true, levels: true, streams: true },
    });
    return classes.flatMap((schoolClass) =>
      subjects
        .filter(
          (subject) =>
            subject.levels.includes(schoolClass.level) &&
            (subject.streams.length === 0 || subject.streams.includes(schoolClass.stream)),
        )
        .map((subject) => ({
          classId: schoolClass.id,
          className: schoolClass.name,
          subjectId: subject.id,
          subjectName: subject.name,
        })),
    );
  }
  const assignments = await db.teachingAssignment.findMany({
    where: { userId: actor.id },
    include: { class: { select: { name: true } }, subject: { select: { name: true } } },
  });
  return assignments.map((assignment) => ({
    classId: assignment.classId,
    className: assignment.class.name,
    subjectId: assignment.subjectId,
    subjectName: assignment.subject.name,
  }));
};

export const listMyHomework = async (actor: ServiceActor) => {
  assertCan(actor, 'homework.manage');
  const rows = await db.homework.findMany({
    where: { deletedAt: null, ...(can(actor, 'result.enter_any') ? {} : { setById: actor.id }) },
    orderBy: { dueAt: 'desc' },
    take: 100,
    include: { subject: { select: { name: true } } },
  });
  const classNames = new Map(
    (await db.schoolClass.findMany({ select: { id: true, name: true } })).map((item) => [
      item.id,
      item.name,
    ]),
  );
  return rows.map((row) => ({ ...row, className: classNames.get(row.classId) ?? '' }));
};

/** What a class has to do, for students and parents. */
export const listHomeworkForClass = async (
  classId: string | null,
  { includePast = false } = {},
) => {
  if (!classId) return [];
  return db.homework.findMany({
    where: {
      classId,
      deletedAt: null,
      ...(includePast ? {} : { dueAt: { gte: new Date(Date.now() - 86_400_000) } }),
    },
    orderBy: { dueAt: 'asc' },
    take: 30,
    include: { subject: { select: { name: true } } },
  });
};

export const createHomework = async (actor: ServiceActor, input: unknown) => {
  const data = parseWith(homeworkSchema, input);
  await assertTeaches(actor, data.classId, data.subjectId);
  return db.$transaction(async (tx) => {
    const row = await tx.homework.create({
      data: {
        classId: data.classId,
        subjectId: data.subjectId,
        title: data.title,
        instructions: data.instructions,
        dueAt: lagosLocalToDate(data.dueAt),
        setById: actor.id,
      },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'CREATE',
        entityType: 'Homework',
        entityId: row.id,
        entityLabel: row.title,
        after: { classId: row.classId, subjectId: row.subjectId, dueAt: row.dueAt.toISOString() },
        ...auditContextFor(actor),
      },
      tx,
    );
    return row;
  });
};

export const deleteHomework = async (actor: ServiceActor, id: string) => {
  const row = await db.homework.findFirst({ where: { id, deletedAt: null } });
  if (!row) throw new NotFoundError('Homework');
  await assertTeaches(actor, row.classId, row.subjectId);
  await db.$transaction(async (tx) => {
    await tx.homework.update({ where: { id }, data: { deletedAt: new Date() } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'Homework',
        entityId: id,
        entityLabel: row.title,
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};
