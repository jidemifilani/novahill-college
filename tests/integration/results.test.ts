import { beforeEach, describe, expect, it } from 'vitest';

import {
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
  ValidationError,
} from '@/lib/api/errors';
import { db } from '@/lib/db';
import { addAssignment } from '@/server/academic-service';
import { getReportCard, saveScoreSheet, setPublication } from '@/server/result-service';

import { createAcademics, createStaff, resetDatabase } from './helpers';

type Fixture = Awaited<ReturnType<typeof createAcademics>>;

describe('score entry authorization', () => {
  let fx: Fixture;

  beforeEach(async () => {
    await resetDatabase();
    fx = await createAcademics();
  });

  const sheet = (
    rows: { studentId: string; ca1: number | null; ca2: number | null; exam: number | null }[],
    subjectId?: string,
  ) => ({
    classId: fx.jssGold.id,
    subjectId: subjectId ?? fx.maths.id,
    termId: fx.term.id,
    rows,
  });

  it('refuses a teacher who is not assigned to the class and subject', async () => {
    const { actor } = await createStaff('teacher');
    await expect(
      saveScoreSheet(actor, sheet([{ studentId: fx.ada.id, ca1: 10, ca2: 10, exam: 40 }])),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(await db.scoreEntry.count()).toBe(0);
  });

  it('lets the assigned teacher save, computes total and grade, and audits the change', async () => {
    const { actor: officer } = await createStaff('exams_officer');
    const { user, actor } = await createStaff('teacher');
    await addAssignment(officer, {
      userId: user.id,
      classId: fx.jssGold.id,
      subjectId: fx.maths.id,
    });

    const result = await saveScoreSheet(
      actor,
      sheet([
        { studentId: fx.ada.id, ca1: 18, ca2: 17, exam: 50 },
        { studentId: fx.bola.id, ca1: 12, ca2: null, exam: null },
      ]),
    );
    expect(result).toEqual({ saved: 2, complete: 1 });
    const ada = await db.scoreEntry.findFirstOrThrow({ where: { studentId: fx.ada.id } });
    expect([ada.total, ada.grade]).toEqual([85, 'A1']);
    const bola = await db.scoreEntry.findFirstOrThrow({ where: { studentId: fx.bola.id } });
    expect([bola.total, bola.grade]).toEqual([null, null]);

    const audit = await db.auditLog.findFirstOrThrow({ where: { action: 'SCORES_SAVED' } });
    expect(audit.actorUserId).toBe(user.id);
    expect(audit.after).toMatchObject({ [fx.ada.id]: { ca1: 18, ca2: 17, exam: 50 } });

    // The same teacher still cannot touch English in the same class.
    await expect(
      saveScoreSheet(
        actor,
        sheet([{ studentId: fx.ada.id, ca1: 1, ca2: 1, exam: 1 }], fx.english.id),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('rejects a crafted request that slips in a student from another class', async () => {
    const { actor } = await createStaff('exams_officer');
    await expect(
      saveScoreSheet(actor, sheet([{ studentId: fx.chidi.id, ca1: 20, ca2: 20, exam: 60 }])),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects scores for a subject the class does not take', async () => {
    const { actor } = await createStaff('exams_officer');
    await expect(
      saveScoreSheet(
        actor,
        sheet([{ studentId: fx.ada.id, ca1: 1, ca2: 1, exam: 1 }], fx.physics.id),
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects out-of-range scores before touching the database', async () => {
    const { actor } = await createStaff('exams_officer');
    await expect(
      saveScoreSheet(actor, sheet([{ studentId: fx.ada.id, ca1: 25, ca2: 1, exam: 1 }])),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('publication', () => {
  let fx: Fixture;

  beforeEach(async () => {
    await resetDatabase();
    fx = await createAcademics();
  });

  it('hides unpublished results from students, then locks scores once published', async () => {
    const { actor } = await createStaff('exams_officer');
    await saveScoreSheet(actor, {
      classId: fx.jssGold.id,
      subjectId: fx.maths.id,
      termId: fx.term.id,
      rows: [
        { studentId: fx.ada.id, ca1: 18, ca2: 17, exam: 50 },
        { studentId: fx.bola.id, ca1: 10, ca2: 10, exam: 30 },
      ],
    });

    await expect(
      getReportCard(fx.ada.id, fx.term.id, { requirePublished: true }),
    ).rejects.toBeInstanceOf(NotFoundError);
    const preview = await getReportCard(fx.ada.id, fx.term.id, { requirePublished: false });
    expect(preview.published).toBe(false);

    await setPublication(actor, { classId: fx.jssGold.id, termId: fx.term.id, published: true });
    const report = await getReportCard(fx.ada.id, fx.term.id, { requirePublished: true });
    expect(report.position).toBe(1);
    expect(report.classSize).toBe(2);
    expect(report.subjects[0]).toMatchObject({
      name: 'Mathematics',
      total: 85,
      grade: 'A1',
      classAverage: 67.5,
    });

    await expect(
      saveScoreSheet(actor, {
        classId: fx.jssGold.id,
        subjectId: fx.maths.id,
        termId: fx.term.id,
        rows: [{ studentId: fx.ada.id, ca1: 20, ca2: 20, exam: 60 }],
      }),
    ).rejects.toBeInstanceOf(PreconditionFailedError);
  });

  it('only lets result.publish holders publish', async () => {
    const { actor } = await createStaff('teacher');
    await expect(
      setPublication(actor, { classId: fx.jssGold.id, termId: fx.term.id, published: true }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
