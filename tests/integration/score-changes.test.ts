import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ForbiddenError, PreconditionFailedError, ValidationError } from '@/lib/api/errors';
import { createSession, validateSessionToken } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { GET as manifest } from '@/app/app-manifest/[area]/route';
import { addAssignment } from '@/server/academic-service';
import { authenticateParent } from '@/server/auth-service';
import { importScores, scoreTemplate } from '@/server/import-service';
import { signOutParentEverywhere } from '@/server/parent-service';
import { getRemarksSheet, saveRemarksSheet } from '@/server/report-service';
import { getScoreSheet, saveScoreChanges, setPublication } from '@/server/result-service';
import { nextStep, scoreProgressFor } from '@/server/score-progress';
import { hashPassword } from '@/lib/auth/password';

import { PASSWORD, context, createAcademics, createStaff, resetDatabase } from './helpers';

vi.mock('@/lib/mailer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mailer')>()),
  sendMail: async () => undefined,
}));

type Part = 'ca1' | 'ca2' | 'exam';
type Change = { studentId: string; part: Part; value: number | null; was: number | null };
let fx: Awaited<ReturnType<typeof createAcademics>>;
let officer: Awaited<ReturnType<typeof createStaff>>['actor'];

const sheet = (changes: Change[], extra: Record<string, unknown> = {}) => ({
  classId: fx.jssGold.id,
  subjectId: fx.maths.id,
  termId: fx.term.id,
  changes,
  ...extra,
});
const set = (studentId: string, part: Part, value: number | null, was: number | null = null) => ({
  studentId,
  part,
  value,
  was,
});
const stored = (studentId: string) =>
  db.scoreEntry.findFirst({
    where: { studentId, subjectId: fx.maths.id, termId: fx.term.id },
    select: { ca1: true, ca2: true, exam: true, total: true, grade: true },
  });

beforeEach(async () => {
  await resetDatabase();
  fx = await createAcademics();
  officer = (await createStaff('exams_officer')).actor;
});

describe('saving single scores', () => {
  it('touches only the boxes sent, and works out the total when all three are in', async () => {
    await saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 18), set(fx.ada.id, 'ca2', 17)]));
    expect(await stored(fx.ada.id)).toEqual({
      ca1: 18,
      ca2: 17,
      exam: null,
      total: null,
      grade: null,
    });
    const result = await saveScoreChanges(officer, sheet([set(fx.ada.id, 'exam', 50)]));
    expect(result).toEqual({ saved: 1, conflicts: [] });
    expect(await stored(fx.ada.id)).toMatchObject({ ca1: 18, ca2: 17, total: 85, grade: 'A1' });
    // Erasing one takes the total and the grade with it.
    await saveScoreChanges(officer, sheet([set(fx.ada.id, 'exam', null, 50)]));
    expect(await stored(fx.ada.id)).toMatchObject({ exam: null, total: null, grade: null });
    expect(await stored(fx.bola.id)).toBeNull();
  });

  it('never overwrites a score somebody else changed, and saves the rest', async () => {
    await saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 14)]));
    // This teacher's screen was opened before that, and still shows an empty box.
    const result = await saveScoreChanges(
      officer,
      sheet([set(fx.ada.id, 'ca1', 9), set(fx.bola.id, 'ca1', 11)]),
    );
    expect(result).toEqual({
      saved: 1,
      conflicts: [{ studentId: fx.ada.id, part: 'ca1', current: 14 }],
    });
    expect((await stored(fx.ada.id))?.ca1).toBe(14);
    expect((await stored(fx.bola.id))?.ca1).toBe(11);
    // Having seen theirs, the teacher may insist.
    await saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 9, 14)]));
    expect((await stored(fx.ada.id))?.ca1).toBe(9);
  });

  it('is not a conflict when both typed the same score, and writes nothing', async () => {
    await saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 14)]));
    const before = await db.auditLog.count();
    expect(await saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 14)]))).toEqual({
      saved: 0,
      conflicts: [],
    });
    expect(await db.auditLog.count()).toBe(before);
  });

  it('keeps both when two people save different parts of one student at the same moment', async () => {
    await Promise.all([
      saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 10)])),
      saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca2', 11)])),
      saveScoreChanges(officer, sheet([set(fx.ada.id, 'exam', 40)])),
    ]);
    expect(await stored(fx.ada.id)).toMatchObject({ ca1: 10, ca2: 11, exam: 40, total: 61 });
  });

  it('of two people saving one box at once, one wins and the other is told', async () => {
    const results = await Promise.all([
      saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 10)])),
      saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 12)])),
    ]);
    expect(results.map((result) => result.saved).sort()).toEqual([0, 1]);
    const lost = results.find((result) => result.saved === 0);
    expect(lost?.conflicts).toEqual([
      { studentId: fx.ada.id, part: 'ca1', current: (await stored(fx.ada.id))?.ca1 },
    ]);
  });

  it('is only for the teacher of that class and subject, and the exams office', async () => {
    const { user, actor } = await createStaff('teacher');
    const changes = sheet([set(fx.ada.id, 'ca1', 10)]);
    await expect(saveScoreChanges(actor, changes)).rejects.toBeInstanceOf(ForbiddenError);
    await addAssignment(officer, {
      userId: user.id,
      classId: fx.jssGold.id,
      subjectId: fx.maths.id,
    });
    expect((await saveScoreChanges(actor, changes)).saved).toBe(1);
    await expect(
      saveScoreChanges(actor, { ...changes, subjectId: fx.english.id }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    const { actor: gate } = await createStaff('gate_security');
    await expect(saveScoreChanges(gate, changes)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('refuses a student of another class, a subject not taken, and impossible marks', async () => {
    await expect(
      saveScoreChanges(officer, sheet([set(fx.chidi.id, 'ca1', 10)])),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 10)], { subjectId: fx.physics.id })),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 21)])),
    ).rejects.toBeInstanceOf(ValidationError);
    // One bad box stops the whole save, so nothing is half done.
    await expect(
      saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 10), set(fx.chidi.id, 'ca1', 10)])),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(await db.scoreEntry.count()).toBe(0);
  });

  it('is locked once the results are published', async () => {
    await saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 10)]));
    await setPublication(officer, {
      classId: fx.jssGold.id,
      termId: fx.term.id,
      published: true,
    });
    await expect(
      saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 20, 10)])),
    ).rejects.toBeInstanceOf(PreconditionFailedError);
    expect((await stored(fx.ada.id))?.ca1).toBe(10);
  });

  it('never slips a score in behind a publication made at the same moment', async () => {
    for (let round = 0; round < 6; round += 1) {
      await db.resultPublication.deleteMany();
      await db.scoreEntry.deleteMany();
      let publishedAt = 0;
      let savedAt = 0;
      await Promise.allSettled([
        setPublication(officer, {
          classId: fx.jssGold.id,
          termId: fx.term.id,
          published: true,
        }).then(() => {
          publishedAt = performance.now();
        }),
        saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', round + 1)])).then(() => {
          savedAt = performance.now();
        }),
      ]);
      const publication = await db.resultPublication.findFirstOrThrow();
      const score = await db.scoreEntry.findFirst();
      // Either the score was in before publication, or it was refused.
      if (score)
        expect(score.createdAt.getTime()).toBeLessThanOrEqual(
          publication.publishedAt.getTime() + 1,
        );
      else expect(savedAt).toBe(0);
      expect(publishedAt).toBeGreaterThan(0);
    }
  });

  it('records who changed what, before and after', async () => {
    await saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 14)]));
    await saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 15, 14)]));
    const audit = await db.auditLog.findFirstOrThrow({
      where: { action: 'SCORES_SAVED' },
      orderBy: { createdAt: 'desc' },
    });
    expect(audit.actorUserId).toBe(officer.id);
    expect(audit.before).toEqual({ [fx.ada.id]: { ca1: 14, ca2: null, exam: null } });
    expect(audit.after).toEqual({ [fx.ada.id]: { ca1: 15, ca2: null, exam: null } });
  });
});

describe('uploading a spreadsheet', () => {
  it('an empty cell never erases a score entered since the template was downloaded', async () => {
    const template = await scoreTemplate(officer, {
      classId: fx.jssGold.id,
      subjectId: fx.maths.id,
      termId: fx.term.id,
    });
    const header = template.headers.join(',');
    await saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 14)]));
    await importScores(officer, {
      classId: fx.jssGold.id,
      subjectId: fx.maths.id,
      termId: fx.term.id,
      csv: `${header}\n${fx.ada.admissionNumber},Test Ada,,12,40`,
    });
    expect(await stored(fx.ada.id)).toMatchObject({ ca1: 14, ca2: 12, exam: 40, total: 66 });
  });

  it('nor one changed while the file was being read', async () => {
    await saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 14)]));
    // Another save holds the sheet, so the upload reads 14 first and then waits.
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let locked = () => {};
    const ready = new Promise<void>((resolve) => {
      locked = resolve;
    });
    const other = db.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`scores:${fx.jssGold.id}:${fx.term.id}`}))`;
        locked();
        await held;
        await tx.scoreEntry.update({
          where: {
            studentId_subjectId_termId: {
              studentId: fx.ada.id,
              subjectId: fx.maths.id,
              termId: fx.term.id,
            },
          },
          data: { ca1: 17 },
        });
      },
      { timeout: 20_000 },
    );
    await ready;
    const upload = importScores(officer, {
      classId: fx.jssGold.id,
      subjectId: fx.maths.id,
      termId: fx.term.id,
      csv: `Admission number,Name,Test 1,Test 2,Exam\n${fx.ada.admissionNumber},Test Ada,,12,40`,
    });
    // Long enough to read the sheet and reach the lock.
    await new Promise((resolve) => setTimeout(resolve, 700));
    release();
    await other;
    await upload;
    expect(await stored(fx.ada.id)).toMatchObject({ ca1: 17, ca2: 12, exam: 40, total: 69 });
  });
});

describe('what is left to enter', () => {
  it('counts each of the teacher’s sheets, unfinished first', async () => {
    const { user } = await createStaff('teacher');
    const assign = (classId: string, subjectId: string) =>
      addAssignment(officer, { userId: user.id, classId, subjectId });
    await assign(fx.jssGold.id, fx.english.id);
    await assign(fx.jssGold.id, fx.maths.id);
    await assign(fx.jssBlue.id, fx.maths.id);
    for (const student of [fx.ada, fx.bola]) {
      await saveScoreChanges(
        officer,
        sheet([set(student.id, 'ca1', 10), set(student.id, 'ca2', 10)]),
      );
    }
    await saveScoreChanges(officer, sheet([set(fx.ada.id, 'exam', 40)]));
    await saveScoreChanges(
      officer,
      sheet(
        [set(fx.chidi.id, 'ca1', 10), set(fx.chidi.id, 'ca2', 10), set(fx.chidi.id, 'exam', 30)],
        { classId: fx.jssBlue.id },
      ),
    );
    const rows = await scoreProgressFor(user.id, fx.term.id);
    expect(rows.map((row) => [row.subjectName, row.className, nextStep(row)])).toEqual([
      ['English Language', 'JSS 1 Gold', 'Test 1: 2 to go'],
      ['Mathematics', 'JSS 1 Gold', 'Exam: 1 to go'],
      ['Mathematics', 'JSS 1 Blue', 'All scores are in'],
    ]);
    expect(rows[1]).toMatchObject({ students: 2, ca1: 2, ca2: 2, exam: 1, complete: 1 });
    // A student who leaves is no longer waited for.
    await db.student.update({ where: { id: fx.bola.id }, data: { status: 'WITHDRAWN' } });
    const after = await scoreProgressFor(user.id, fx.term.id);
    const maths = after.find(
      (row) => row.classId === fx.jssGold.id && row.subjectId === fx.maths.id,
    );
    expect(maths && nextStep(maths)).toBe('All scores are in');
    await setPublication(officer, {
      classId: fx.jssGold.id,
      termId: fx.term.id,
      published: true,
    });
    const locked = await scoreProgressFor(user.id, fx.term.id);
    expect(locked.filter((row) => row.published).map(nextStep)).toEqual([
      'Published and locked',
      'Published and locked',
    ]);
    expect(await scoreProgressFor(officer.id, fx.term.id)).toEqual([]);
  });

  it('the sheet’s version changes whenever its scores do', async () => {
    const params = { classId: fx.jssGold.id, subjectId: fx.maths.id, termId: fx.term.id };
    const first = (await getScoreSheet(officer, params)).version;
    expect((await getScoreSheet(officer, params)).version).toBe(first);
    await saveScoreChanges(officer, sheet([set(fx.ada.id, 'ca1', 14)]));
    expect((await getScoreSheet(officer, params)).version).not.toBe(first);
  });
});

describe('report-card remarks', () => {
  it('show the average and the days in the register, and saving one student leaves the rest', async () => {
    const { user, actor } = await createStaff('teacher');
    await db.schoolClass.update({ where: { id: fx.jssGold.id }, data: { formTeacherId: user.id } });
    await saveScoreChanges(
      officer,
      sheet([set(fx.ada.id, 'ca1', 18), set(fx.ada.id, 'ca2', 17), set(fx.ada.id, 'exam', 50)]),
    );
    const mark = (studentId: string, day: number, status: 'PRESENT' | 'LATE' | 'ABSENT') =>
      db.attendanceRecord.create({
        data: {
          studentId,
          classId: fx.jssGold.id,
          date: new Date(Date.UTC(2026, 8, day)),
          status,
        },
      });
    await mark(fx.ada.id, 15, 'PRESENT');
    await mark(fx.ada.id, 16, 'LATE');
    await mark(fx.ada.id, 17, 'ABSENT');
    await mark(fx.bola.id, 15, 'PRESENT');
    const remarks = await getRemarksSheet(actor, fx.jssGold.id, fx.term.id);
    expect(remarks.registerOpened).toBe(3);
    const ada = remarks.rows.find((row) => row.studentId === fx.ada.id);
    expect(ada).toMatchObject({ average: 85, registerPresent: 2 });

    const row = (studentId: string, teacherRemark: string) => ({
      studentId,
      teacherRemark,
      principalRemark: '',
      ratings: {},
      daysOpened: 3,
      daysPresent: 2,
    });
    const save = (rows: ReturnType<typeof row>[]) =>
      saveRemarksSheet(actor, { classId: fx.jssGold.id, termId: fx.term.id, rows });
    await save([row(fx.ada.id, 'An excellent term.'), row(fx.bola.id, 'A fair term.')]);
    await save([row(fx.bola.id, 'Improving.')]);
    const saved = await db.termReport.findMany({ orderBy: { teacherRemark: 'asc' } });
    expect(saved.map((report) => report.teacherRemark)).toEqual([
      'An excellent term.',
      'Improving.',
    ]);
  });
});

describe('staying signed in on a parent’s own phone', () => {
  const DAY = 86_400_000;
  const makeParent = async () =>
    db.guardian.create({
      data: {
        email: 'mum@example.com',
        firstName: 'Ngozi',
        lastName: 'Eze',
        status: 'ACTIVE',
        passwordHash: await hashPassword(PASSWORD),
      },
    });
  const signIn = (stay?: boolean) =>
    authenticateParent(
      { email: 'mum@example.com', password: PASSWORD, ...(stay === undefined ? {} : { stay }) },
      context(),
    );
  /** Moves the clock by moving everything the session stores back. */
  const daysLater = async (days: number) =>
    db.$executeRaw`UPDATE sessions SET
      "expiresAt" = "expiresAt" - make_interval(days => ${days}),
      "absoluteExpiresAt" = "absoluteExpiresAt" - make_interval(days => ${days}),
      "lastSeenAt" = "lastSeenAt" - make_interval(days => ${days})`;

  it('is off unless the parent asks', async () => {
    await makeParent();
    for (const stay of [undefined, false]) {
      const { session } = await signIn(stay);
      expect(session.keepUntil).toBeUndefined();
      const row = await db.session.findUniqueOrThrow({ where: { id: session.id } });
      expect(row.idleSeconds).toBeNull();
      expect(row.expiresAt.getTime() - Date.now()).toBeLessThan(DAY);
    }
  });

  it('lasts 30 days without use, starts again with use, and ends after 90', async () => {
    await makeParent();
    const { session } = await signIn(true);
    const check = () => validateSessionToken(session.token, 'PARENT');
    const days = (session.keepUntil!.getTime() - Date.now()) / DAY;
    expect(Math.round(days)).toBe(90);
    await daysLater(29);
    expect(await check()).not.toBeNull();
    // That visit started a new 30 days, in one go from the first.
    await daysLater(29);
    expect(await check()).not.toBeNull();
    await daysLater(29);
    expect(await check()).not.toBeNull();
    await daysLater(4);
    expect(await check()).toBeNull();
  });

  it('ends after 30 days without use', async () => {
    await makeParent();
    const { session } = await signIn(true);
    await daysLater(31);
    expect(await validateSessionToken(session.token, 'PARENT')).toBeNull();
  });

  it('is never given to staff, whatever is asked', async () => {
    const { user } = await createStaff('teacher');
    const session = await createSession({ scope: 'STAFF', userId: user.id }, context(), {
      staySignedIn: true,
    });
    expect(session.keepUntil).toBeUndefined();
    const row = await db.session.findUniqueOrThrow({ where: { id: session.id } });
    expect(row.idleSeconds).toBeNull();
    expect(row.absoluteExpiresAt.getTime() - Date.now()).toBeLessThan(8 * DAY);
  });

  it('"sign out everywhere" ends every phone, and only this parent’s', async () => {
    const mum = await makeParent();
    const dad = await db.guardian.create({
      data: { email: 'dad@example.com', firstName: 'Emeka', lastName: 'Obi', status: 'ACTIVE' },
    });
    const phone = (await signIn(true)).session;
    const tablet = (await signIn(false)).session;
    const other = await createSession({ scope: 'PARENT', guardianId: dad.id }, context(), {
      staySignedIn: true,
    });
    const ended = await signOutParentEverywhere(
      {
        id: mum.id,
        email: mum.email,
        firstName: 'Ngozi',
        lastName: 'Eze',
        fullName: 'Ngozi Eze',
        phone: null,
        preferredChannel: 'EMAIL',
        sessionId: phone.id,
        childIds: [],
      },
      context(),
    );
    expect(ended).toBe(2);
    expect(await validateSessionToken(phone.token, 'PARENT')).toBeNull();
    expect(await validateSessionToken(tablet.token, 'PARENT')).toBeNull();
    expect(await validateSessionToken(other.token, 'PARENT')).not.toBeNull();
    expect(
      await db.auditLog.findFirst({ where: { action: 'SESSIONS_REVOKED', entityId: mum.id } }),
    ).toMatchObject({ after: { ended: 2 } });
  });
});

describe('the app manifests', () => {
  const load = async (area: string) =>
    manifest(new Request('http://localhost:3000/'), { params: Promise.resolve({ area }) });

  it('describe three separate apps that each open their own place', async () => {
    const all = await Promise.all(
      ['parents', 'students', 'staff'].map(async (area) => (await load(area)).json()),
    );
    expect(all.map((app) => app.start_url)).toEqual(['/parent', '/portal', '/admin']);
    expect(new Set(all.map((app) => app.id)).size).toBe(3);
    expect(all.map((app) => app.name)).toEqual([
      'Novahill Parents',
      'Novahill Students',
      'Novahill Staff',
    ]);
    for (const app of all) {
      // What a phone asks for before it offers to install.
      expect(app).toMatchObject({ scope: '/', display: 'standalone' });
      expect(app.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual([
        '192x192',
        '512x512',
        '512x512',
      ]);
      expect(app.icons.some((icon: { purpose: string }) => icon.purpose === 'maskable')).toBe(true);
    }
  });

  it('there is no other', async () => {
    for (const area of ['admin', '__proto__', 'constructor', '']) {
      expect((await load(area)).status).toBe(404);
    }
  });
});
