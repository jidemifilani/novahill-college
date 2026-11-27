import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AppError,
  ForbiddenError,
  PreconditionFailedError,
  ValidationError,
} from '@/lib/api/errors';
import { db } from '@/lib/db';
import {
  attendanceSummary,
  lagosToday,
  notifyAbsences,
  saveRegister,
} from '@/server/attendance-service';
import { createHomework, listHomeworkForClass } from '@/server/homework-service';
import {
  createLessonNote,
  reviewLessonNote,
  submitLessonNote,
  updateLessonNote,
} from '@/server/lesson-note-service';
import { saveTimetable } from '@/server/timetable-service';

import { createAcademics, createStaff, resetDatabase } from './helpers';

vi.mock('@/lib/mailer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mailer')>()),
  sendMail: async () => undefined,
}));

describe('attendance (recommendation 37)', () => {
  beforeEach(resetDatabase);

  it('lets a form teacher mark their own class, tells families of absences once, and counts the term', async () => {
    const { user, actor } = await createStaff('teacher');
    const { jssGold, jssBlue, ada, bola, chidi } = await createAcademics();
    await db.schoolClass.update({ where: { id: jssGold.id }, data: { formTeacherId: user.id } });
    const today = lagosToday();

    const result = await saveRegister(actor, {
      classId: jssGold.id,
      date: today,
      marks: [
        { studentId: ada.id, status: 'PRESENT' },
        { studentId: bola.id, status: 'ABSENT' },
        // Not in this class: ignored.
        { studentId: chidi.id, status: 'ABSENT' },
      ],
    });
    expect(result).toMatchObject({ PRESENT: 1, ABSENT: 1, isToday: true });

    expect(await notifyAbsences(jssGold.id, today)).toBe(1);
    expect(await notifyAbsences(jssGold.id, today)).toBe(0);
    expect(
      await db.notificationLog.count({ where: { template: 'absence_alert' } }),
    ).toBeGreaterThan(0);

    await expect(
      saveRegister(actor, {
        classId: jssBlue.id,
        date: today,
        marks: [{ studentId: chidi.id, status: 'PRESENT' }],
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      saveRegister(actor, {
        classId: jssGold.id,
        date: '2099-01-01',
        marks: [{ studentId: ada.id, status: 'PRESENT' }],
      }),
    ).rejects.toBeInstanceOf(PreconditionFailedError);

    const day = new Date(`${today}T00:00:00Z`);
    const summary = await attendanceSummary(bola.id, day, day);
    expect(summary).toMatchObject({ days: 1, absent: 1, rate: 0 });
  });
});

describe('timetables (recommendation 38)', () => {
  beforeEach(resetDatabase);

  it('refuses to book a teacher into two classes at once', async () => {
    const { actor } = await createStaff('exams_officer');
    const { user: teacher } = await createStaff('teacher');
    const { jssGold, jssBlue, maths } = await createAcademics();
    const period = { dayOfWeek: 1, period: 2, subjectId: maths.id, teacherId: teacher.id };
    expect(await saveTimetable(actor, { classId: jssGold.id, slots: [period] })).toEqual({
      periods: 1,
    });
    await expect(
      saveTimetable(actor, { classId: jssBlue.id, slots: [period] }),
    ).rejects.toBeInstanceOf(ValidationError);
    // Saving the same class again replaces its week rather than clashing with itself.
    expect(await saveTimetable(actor, { classId: jssGold.id, slots: [period] })).toEqual({
      periods: 1,
    });
  });
});

describe('homework (recommendation 39)', () => {
  beforeEach(resetDatabase);

  it('lets teachers set work only for their own class and subject', async () => {
    const { user, actor } = await createStaff('teacher');
    const { jssGold, jssBlue, maths } = await createAcademics();
    await db.teachingAssignment.create({
      data: { userId: user.id, classId: jssGold.id, subjectId: maths.id },
    });
    const due = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 16);
    await createHomework(actor, {
      classId: jssGold.id,
      subjectId: maths.id,
      title: 'Exercise 4B',
      instructions: 'Questions 1 to 10.',
      dueAt: due,
    });
    expect(await listHomeworkForClass(jssGold.id)).toHaveLength(1);
    await expect(
      createHomework(actor, {
        classId: jssBlue.id,
        subjectId: maths.id,
        title: 'Nope',
        instructions: 'Not mine.',
        dueAt: due,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('lesson notes (recommendation 40)', () => {
  beforeEach(resetDatabase);

  const note = (subjectId: string) => ({
    subjectId,
    classLevel: 'JSS1',
    weekStarting: '2026-11-30',
    topic: 'Fractions',
    objectives: 'Add and subtract fractions with unlike denominators.',
    content: 'Introduction, worked examples, pair practice and an exit ticket.',
    resources: '',
  });

  it('moves from draft to submitted to returned to approved, and locks while submitted', async () => {
    const { actor: teacher } = await createStaff('teacher');
    const { actor: head } = await createStaff('head_of_department');
    const { maths } = await createAcademics();
    const draft = await createLessonNote(teacher, note(maths.id));
    await submitLessonNote(teacher, draft.id);
    await expect(updateLessonNote(teacher, draft.id, note(maths.id))).rejects.toBeInstanceOf(
      PreconditionFailedError,
    );
    await expect(reviewLessonNote(head, draft.id, { decision: 'RETURNED' })).rejects.toBeInstanceOf(
      ValidationError,
    );
    await reviewLessonNote(head, draft.id, {
      decision: 'RETURNED',
      comment: 'Add an evaluation step.',
    });
    await updateLessonNote(teacher, draft.id, { ...note(maths.id), topic: 'Fractions, revised' });
    await submitLessonNote(teacher, draft.id);
    await reviewLessonNote(head, draft.id, { decision: 'APPROVED' });
    const final = await db.lessonNote.findUniqueOrThrow({ where: { id: draft.id } });
    expect(final.status).toBe('APPROVED');
    expect(final.topic).toBe('Fractions, revised');
  });

  it('stops teachers reviewing, and reviewers reviewing their own notes', async () => {
    const { actor: teacher } = await createStaff('teacher');
    const { actor: head } = await createStaff('head_of_department');
    const { maths } = await createAcademics();
    const own = await createLessonNote(head, note(maths.id));
    await submitLessonNote(head, own.id);
    await expect(reviewLessonNote(head, own.id, { decision: 'APPROVED' })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(
      reviewLessonNote(teacher, own.id, { decision: 'APPROVED' }),
    ).rejects.toBeInstanceOf(AppError);
  });
});
