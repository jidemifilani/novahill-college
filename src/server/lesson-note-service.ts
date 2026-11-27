import 'server-only';

import { ForbiddenError, NotFoundError, PreconditionFailedError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { assertCan, can } from '@/lib/rbac/guard';
import { lessonNoteReviewSchema, lessonNoteSchema } from '@/lib/validation/teaching';
import { sendMail, genericEmail } from '@/lib/mailer';
import { serverEnv } from '@/lib/env';

import { getSchoolProfile } from './settings-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Weekly lesson notes (recommendation 40): written by teachers, submitted for
 * review, approved or returned with comments by a head of department. Only
 * drafts and returned notes can be edited, so an approved note never changes.
 */

const EDITABLE = new Set(['DRAFT', 'RETURNED']);

const noteData = (data: ReturnType<typeof lessonNoteSchema.parse>) => ({
  subjectId: data.subjectId,
  classLevel: data.classLevel,
  weekStarting: new Date(`${data.weekStarting}T00:00:00Z`),
  topic: data.topic,
  objectives: data.objectives,
  content: data.content,
  resources: data.resources ?? null,
});

export const listMyLessonNotes = async (actor: ServiceActor) => {
  assertCan(actor, 'lesson_note.write');
  return db.lessonNote.findMany({
    where: { teacherId: actor.id },
    orderBy: [{ weekStarting: 'desc' }, { createdAt: 'desc' }],
    take: 60,
    include: { subject: { select: { name: true } } },
  });
};

export const reviewQueue = async (actor: ServiceActor) => {
  assertCan(actor, 'lesson_note.review');
  const notes = await db.lessonNote.findMany({
    where: { status: 'SUBMITTED', teacherId: { not: actor.id } },
    orderBy: { submittedAt: 'asc' },
    include: { subject: { select: { name: true } } },
  });
  const teachers = new Map(
    (
      await db.user.findMany({
        where: { id: { in: notes.map((note) => note.teacherId) } },
        select: { id: true, firstName: true, lastName: true },
      })
    ).map((teacher) => [teacher.id, `${teacher.firstName} ${teacher.lastName}`]),
  );
  return notes.map((note) => ({ ...note, teacherName: teachers.get(note.teacherId) ?? 'Teacher' }));
};

/** The author, or a reviewer, may read a note. */
export const getLessonNote = async (actor: ServiceActor, id: string) => {
  const note = await db.lessonNote.findUnique({
    where: { id },
    include: { subject: { select: { name: true } } },
  });
  if (!note) throw new NotFoundError('Lesson note');
  if (note.teacherId !== actor.id && !can(actor, 'lesson_note.review')) {
    throw new ForbiddenError('You can open your own lesson notes only.');
  }
  const teacher = await db.user.findUnique({
    where: { id: note.teacherId },
    select: { firstName: true, lastName: true },
  });
  return { ...note, teacherName: teacher ? `${teacher.firstName} ${teacher.lastName}` : 'Teacher' };
};

export const createLessonNote = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'lesson_note.write');
  const data = parseWith(lessonNoteSchema, input);
  return db.$transaction(async (tx) => {
    const note = await tx.lessonNote.create({ data: { ...noteData(data), teacherId: actor.id } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'CREATE',
        entityType: 'LessonNote',
        entityId: note.id,
        entityLabel: note.topic,
        ...auditContextFor(actor),
      },
      tx,
    );
    return note;
  });
};

export const updateLessonNote = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'lesson_note.write');
  const data = parseWith(lessonNoteSchema, input);
  const note = await db.lessonNote.findUnique({ where: { id } });
  if (!note || note.teacherId !== actor.id) throw new NotFoundError('Lesson note');
  if (!EDITABLE.has(note.status)) {
    throw new PreconditionFailedError('Submitted and approved notes cannot be changed.');
  }
  return db.lessonNote.update({ where: { id }, data: noteData(data) });
};

export const submitLessonNote = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'lesson_note.write');
  const result = await db.lessonNote.updateMany({
    where: { id, teacherId: actor.id, status: { in: ['DRAFT', 'RETURNED'] } },
    data: { status: 'SUBMITTED', submittedAt: new Date() },
  });
  if (result.count !== 1)
    throw new PreconditionFailedError('Only a draft or returned note can be submitted.');
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'SUBMITTED',
    entityType: 'LessonNote',
    entityId: id,
    entityLabel: 'Lesson note',
    ...auditContextFor(actor),
  });
};

export const reviewLessonNote = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'lesson_note.review');
  const data = parseWith(lessonNoteReviewSchema, input);
  const note = await db.lessonNote.findUnique({ where: { id } });
  if (!note) throw new NotFoundError('Lesson note');
  if (note.teacherId === actor.id)
    throw new ForbiddenError('You cannot review your own lesson note.');
  const moved = await db.lessonNote.updateMany({
    where: { id, status: 'SUBMITTED' },
    data: {
      status: data.decision,
      reviewerId: actor.id,
      reviewComment: data.comment ?? null,
      reviewedAt: new Date(),
    },
  });
  if (moved.count !== 1) throw new PreconditionFailedError('This note is not waiting for review.');
  await recordAudit({
    actor: auditActorFor(actor),
    action: data.decision === 'APPROVED' ? 'APPROVED' : 'RETURNED',
    entityType: 'LessonNote',
    entityId: id,
    entityLabel: note.topic,
    after: { comment: data.comment ?? null },
    ...auditContextFor(actor),
  });
  const teacher = await db.user.findUnique({
    where: { id: note.teacherId },
    select: { email: true, firstName: true },
  });
  if (teacher) {
    const school = await getSchoolProfile();
    await sendMail({
      to: teacher.email,
      ...genericEmail(
        school.schoolName,
        data.decision === 'APPROVED'
          ? `Lesson note approved: ${note.topic}`
          : `Lesson note returned: ${note.topic}`,
        [
          `Hello ${teacher.firstName},`,
          data.decision === 'APPROVED'
            ? 'Your lesson note has been approved.'
            : 'Your lesson note has been returned with comments. Update it and submit it again.',
          ...(data.comment ? [`Comment: ${data.comment}`] : []),
        ],
        {
          url: `${serverEnv.APP_URL.replace(/\/$/, '')}/admin/lesson-notes/${id}`,
          label: 'Open the note',
        },
      ),
    });
  }
};
