import 'server-only';
import { parseWith } from '@/lib/api/validate';

import { ConflictError, NotFoundError } from '@/lib/api/errors';
import { diffSnapshots, recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { isoDateToDate } from '@/lib/dates';
import { CLASS_LEVEL_LABEL, STREAM_LABEL, TERM_LABEL, isSeniorLevel } from '@/lib/labels';
import { assertCan } from '@/lib/rbac/guard';
import {
  assignmentSchema,
  classSchema,
  sessionSchema,
  subjectSchema,
  termSchema,
} from '@/lib/validation/admin';
import type { ClassLevel, Stream } from '@/generated/prisma/client';

import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/** Sessions, terms, classes, subjects and teaching assignments. */

export const termLabel = (term: { name: keyof typeof TERM_LABEL; session: { name: string } }) =>
  `${TERM_LABEL[term.name]}, ${term.session.name}`;

export const className = (level: ClassLevel, arm: string, stream: Stream) =>
  isSeniorLevel(level)
    ? `${CLASS_LEVEL_LABEL[level]} ${arm} (${STREAM_LABEL[stream]})`
    : `${CLASS_LEVEL_LABEL[level]} ${arm}`;

export const getCurrentTerm = async () =>
  (await db.term.findFirst({ where: { isCurrent: true }, include: { session: true } })) ??
  (await db.term.findFirst({ orderBy: { startsOn: 'desc' }, include: { session: true } }));

export const listTerms = async () =>
  db.term.findMany({
    orderBy: { startsOn: 'desc' },
    include: { session: { select: { name: true } } },
  });

export const listSessions = async (actor: ServiceActor) => {
  assertCan(actor, 'academic.read');
  return db.academicSession.findMany({
    orderBy: { startsOn: 'desc' },
    include: { terms: { orderBy: { startsOn: 'asc' } } },
  });
};

export const listClasses = async () =>
  db.schoolClass.findMany({
    orderBy: [{ level: 'asc' }, { arm: 'asc' }],
    include: {
      formTeacher: { select: { id: true, firstName: true, lastName: true } },
      _count: { select: { students: { where: { deletedAt: null, status: 'ACTIVE' } } } },
    },
  });

export const listSubjects = async () =>
  db.subject.findMany({ orderBy: [{ isCore: 'desc' }, { name: 'asc' }] });

/** Subjects a class takes: offered at its level and, for seniors, its stream. */
export const subjectsForClass = async (classId: string) => {
  const schoolClass = await db.schoolClass.findUnique({
    where: { id: classId },
    select: { level: true, stream: true },
  });
  if (!schoolClass) throw new NotFoundError('Class');
  const subjects = await db.subject.findMany({
    where: { levels: { has: schoolClass.level } },
    orderBy: [{ isCore: 'desc' }, { name: 'asc' }],
  });
  return subjects.filter(
    (subject) => subject.streams.length === 0 || subject.streams.includes(schoolClass.stream),
  );
};

// ── Sessions and terms ──────────────────────────────────────────────────────

export const createSession = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'term.manage');
  const data = parseWith(sessionSchema, input);
  return db.$transaction(async (tx) => {
    const session = await tx.academicSession.create({
      data: {
        name: data.name,
        startsOn: isoDateToDate(data.startsOn),
        endsOn: isoDateToDate(data.endsOn),
      },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'CREATE',
        entityType: 'AcademicSession',
        entityId: session.id,
        entityLabel: session.name,
        after: data,
        ...auditContextFor(actor),
      },
      tx,
    );
    return session;
  });
};

export const createTerm = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'term.manage');
  const data = parseWith(termSchema, input);
  return db.$transaction(async (tx) => {
    const session = await tx.academicSession.findUnique({ where: { id: data.sessionId } });
    if (!session) throw new NotFoundError('Session');
    const term = await tx.term.create({
      data: {
        sessionId: data.sessionId,
        name: data.name,
        startsOn: isoDateToDate(data.startsOn),
        endsOn: isoDateToDate(data.endsOn),
      },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'CREATE',
        entityType: 'Term',
        entityId: term.id,
        entityLabel: `${TERM_LABEL[term.name]}, ${session.name}`,
        after: data,
        ...auditContextFor(actor),
      },
      tx,
    );
    return term;
  });
};

/** Exactly one current term (and its session) at a time. */
export const setCurrentTerm = async (actor: ServiceActor, termId: string) => {
  assertCan(actor, 'term.manage');
  return db.$transaction(async (tx) => {
    const term = await tx.term.findUnique({ where: { id: termId }, include: { session: true } });
    if (!term) throw new NotFoundError('Term');
    const previous = await tx.term.findFirst({
      where: { isCurrent: true },
      include: { session: true },
    });
    await tx.term.updateMany({ where: { isCurrent: true }, data: { isCurrent: false } });
    await tx.academicSession.updateMany({ where: { isCurrent: true }, data: { isCurrent: false } });
    await tx.term.update({ where: { id: termId }, data: { isCurrent: true } });
    await tx.academicSession.update({ where: { id: term.sessionId }, data: { isCurrent: true } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'Term',
        entityId: termId,
        entityLabel: 'Current term',
        before: { current: previous ? termLabel(previous) : null },
        after: { current: termLabel(term) },
        ...auditContextFor(actor),
      },
      tx,
    );
    return term;
  });
};

// ── Classes ─────────────────────────────────────────────────────────────────

const normaliseClass = (input: unknown) => {
  const data = parseWith(classSchema, input);
  // Junior classes have one general curriculum; a stream on them is a mistake.
  const stream: Stream = isSeniorLevel(data.level)
    ? data.stream === 'GENERAL'
      ? 'SCIENCE'
      : data.stream
    : 'GENERAL';
  return { ...data, stream, name: className(data.level, data.arm, stream) };
};

export const createClass = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'class.manage');
  const data = normaliseClass(input);
  return db.$transaction(async (tx) => {
    const created = await tx.schoolClass.create({ data });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'CREATE',
        entityType: 'SchoolClass',
        entityId: created.id,
        entityLabel: created.name,
        after: data,
        ...auditContextFor(actor),
      },
      tx,
    );
    return created;
  });
};

export const updateClass = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'class.manage');
  const data = normaliseClass(input);
  return db.$transaction(async (tx) => {
    const existing = await tx.schoolClass.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Class');
    const active = await tx.student.count({
      where: { classId: id, deletedAt: null, status: 'ACTIVE' },
    });
    if (data.capacity < active) {
      throw new ConflictError(
        `${existing.name} already has ${active} students. Capacity cannot go below that.`,
        [{ path: 'capacity', message: `At least ${active}.` }],
      );
    }
    const updated = await tx.schoolClass.update({ where: { id }, data });
    const { id: _id, createdAt: _c, updatedAt: _u, ...before } = existing;
    const diff = diffSnapshots(before, data);
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'SchoolClass',
        entityId: id,
        entityLabel: updated.name,
        before: diff.before,
        after: diff.after,
        ...auditContextFor(actor),
      },
      tx,
    );
    return updated;
  });
};

// ── Subjects ────────────────────────────────────────────────────────────────

export const createSubject = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'subject.manage');
  const data = parseWith(subjectSchema, input);
  return db.$transaction(async (tx) => {
    const subject = await tx.subject.create({ data });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'CREATE',
        entityType: 'Subject',
        entityId: subject.id,
        entityLabel: subject.name,
        after: data,
        ...auditContextFor(actor),
      },
      tx,
    );
    return subject;
  });
};

export const updateSubject = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'subject.manage');
  const data = parseWith(subjectSchema, input);
  return db.$transaction(async (tx) => {
    const existing = await tx.subject.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Subject');
    const subject = await tx.subject.update({ where: { id }, data });
    const diff = diffSnapshots(
      {
        code: existing.code,
        name: existing.name,
        levels: existing.levels,
        streams: existing.streams,
        isCore: existing.isCore,
      },
      data,
    );
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'Subject',
        entityId: id,
        entityLabel: subject.name,
        before: diff.before,
        after: diff.after,
        ...auditContextFor(actor),
      },
      tx,
    );
    return subject;
  });
};

// ── Teaching assignments ────────────────────────────────────────────────────

export const listAssignments = async (filters: { userId?: string }) =>
  db.teachingAssignment.findMany({
    where: filters.userId ? { userId: filters.userId } : {},
    orderBy: [{ class: { level: 'asc' } }, { class: { arm: 'asc' } }, { subject: { name: 'asc' } }],
    include: {
      user: { select: { id: true, firstName: true, lastName: true } },
      class: { select: { id: true, name: true } },
      subject: { select: { id: true, name: true, code: true } },
    },
  });

export const addAssignment = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'assignment.manage');
  const data = parseWith(assignmentSchema, input);
  return db.$transaction(async (tx) => {
    const [user, schoolClass, subject] = await Promise.all([
      tx.user.findFirst({ where: { id: data.userId, deletedAt: null }, select: { email: true } }),
      tx.schoolClass.findUnique({
        where: { id: data.classId },
        select: { name: true, level: true, stream: true },
      }),
      tx.subject.findUnique({
        where: { id: data.subjectId },
        select: { name: true, levels: true, streams: true },
      }),
    ]);
    if (!user) throw new NotFoundError('Staff member');
    if (!schoolClass) throw new NotFoundError('Class');
    if (!subject) throw new NotFoundError('Subject');
    const offered =
      subject.levels.includes(schoolClass.level) &&
      (subject.streams.length === 0 || subject.streams.includes(schoolClass.stream));
    if (!offered) {
      throw new ConflictError(`${schoolClass.name} does not take ${subject.name}.`, [
        { path: 'subjectId', message: 'Not offered in this class.' },
      ]);
    }
    const assignment = await tx.teachingAssignment.create({ data });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'CREATE',
        entityType: 'TeachingAssignment',
        entityId: assignment.id,
        entityLabel: `${user.email}: ${subject.name}, ${schoolClass.name}`,
        after: data,
        ...auditContextFor(actor),
      },
      tx,
    );
    return assignment;
  });
};

export const removeAssignment = async (actor: ServiceActor, id: string): Promise<void> => {
  assertCan(actor, 'assignment.manage');
  await db.$transaction(async (tx) => {
    const existing = await tx.teachingAssignment.findUnique({
      where: { id },
      include: {
        user: { select: { email: true } },
        class: { select: { name: true } },
        subject: { select: { name: true } },
      },
    });
    if (!existing) throw new NotFoundError('Assignment');
    await tx.teachingAssignment.delete({ where: { id } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'TeachingAssignment',
        entityId: id,
        entityLabel: `${existing.user.email}: ${existing.subject.name}, ${existing.class.name}`,
        before: {
          userId: existing.userId,
          classId: existing.classId,
          subjectId: existing.subjectId,
        },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};
