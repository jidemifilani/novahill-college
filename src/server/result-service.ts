import 'server-only';
import { parseWith } from '@/lib/api/validate';

import {
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
  ValidationError,
} from '@/lib/api/errors';
import { recordAudit } from '@/lib/audit';
import { db, type DbClient } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import {
  averageOf,
  computeResult,
  gradeFor,
  type ScoreComponent,
  type ScoreInput,
} from '@/lib/grading';
import { TERM_LABEL } from '@/lib/labels';
import { assertCan, can } from '@/lib/rbac/guard';
import { publicationSchema, scoreChangesSchema, scoreSheetSchema } from '@/lib/validation/admin';

import { subjectsForClass } from './academic-service';
import { notifyMany, type NotifyJob } from './notifications';
import { alertSecurityEvent } from './security-alerts';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Score entry, publication and report cards.
 *
 * Authorization is two-layered. `result.enter_any` may edit any sheet.
 * `result.enter` alone may edit only the class-and-subject pairs in the
 * teacher's TeachingAssignment rows. Both are checked here on the server, and
 * every submitted student id must belong to the class, so a crafted request
 * cannot write scores for another class.
 */

export const canEnterScores = async (
  actor: ServiceActor,
  classId: string,
  subjectId: string,
): Promise<boolean> => {
  if (can(actor, 'result.enter_any')) return true;
  if (!can(actor, 'result.enter')) return false;
  const assignment = await db.teachingAssignment.findFirst({
    where: { userId: actor.id, classId, subjectId },
    select: { id: true },
  });
  return assignment !== null;
};

const LOCKED =
  'Results for this class and term are published, so scores are locked. Ask the exams officer to withdraw publication first.';

const isPublished = async (classId: string, termId: string): Promise<boolean> =>
  (await db.resultPublication.findUnique({
    where: { classId_termId: { classId, termId } },
    select: { id: true },
  })) !== null;

export type ScoreSheetRow = {
  studentId: string;
  admissionNumber: string;
  name: string;
  ca1: number | null;
  ca2: number | null;
  exam: number | null;
  total: number | null;
  grade: string | null;
};

export type ScoreSheet = {
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  termId: string;
  termLabel: string;
  published: boolean;
  canEdit: boolean;
  /** Differs whenever the stored sheet does, e.g. after a spreadsheet upload. */
  version: string;
  rows: ScoreSheetRow[];
};

export const getScoreSheet = async (
  actor: ServiceActor,
  params: { classId: string; subjectId: string; termId: string },
): Promise<ScoreSheet> => {
  const mayEnter = await canEnterScores(actor, params.classId, params.subjectId);
  if (!mayEnter && !can(actor, 'result.read')) {
    throw new ForbiddenError(
      'You can only open score sheets for the subjects and classes you teach.',
    );
  }

  const [schoolClass, subject, term] = await Promise.all([
    db.schoolClass.findUnique({ where: { id: params.classId }, select: { id: true, name: true } }),
    db.subject.findUnique({ where: { id: params.subjectId }, select: { id: true, name: true } }),
    db.term.findUnique({
      where: { id: params.termId },
      include: { session: { select: { name: true } } },
    }),
  ]);
  if (!schoolClass) throw new NotFoundError('Class');
  if (!subject) throw new NotFoundError('Subject');
  if (!term) throw new NotFoundError('Term');

  const [students, scores, published] = await Promise.all([
    db.student.findMany({
      where: { classId: params.classId, deletedAt: null, status: 'ACTIVE' },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      select: { id: true, admissionNumber: true, firstName: true, lastName: true },
    }),
    db.scoreEntry.findMany({
      where: { classId: params.classId, subjectId: params.subjectId, termId: params.termId },
      include: {
        student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
      },
    }),
    isPublished(params.classId, params.termId),
  ]);

  const byStudent = new Map(scores.map((score) => [score.studentId, score]));
  const rows: ScoreSheetRow[] = students.map((student) => {
    const score = byStudent.get(student.id);
    return {
      studentId: student.id,
      admissionNumber: student.admissionNumber,
      name: `${student.lastName}, ${student.firstName}`,
      ca1: score?.ca1 ?? null,
      ca2: score?.ca2 ?? null,
      exam: score?.exam ?? null,
      total: score?.total ?? null,
      grade: score?.grade ?? null,
    };
  });

  return {
    classId: schoolClass.id,
    className: schoolClass.name,
    subjectId: subject.id,
    subjectName: subject.name,
    termId: term.id,
    termLabel: `${TERM_LABEL[term.name]}, ${term.session.name}`,
    published,
    canEdit: mayEnter && !published,
    version: rows
      .map((row) => [row.studentId.slice(0, 8), row.ca1, row.ca2, row.exam].join('.'))
      .join('|'),
    rows,
  };
};

/** The rules every way of writing scores shares. Throws unless this save may go ahead. */
const assertSheetEditable = async (
  actor: ServiceActor,
  data: { classId: string; subjectId: string; termId: string },
  ids: string[],
): Promise<void> => {
  if (!(await canEnterScores(actor, data.classId, data.subjectId))) {
    throw new ForbiddenError(
      'You can only enter scores for the subjects and classes you are assigned to teach.',
      {
        classId: data.classId,
        subjectId: data.subjectId,
      },
    );
  }
  if (await isPublished(data.classId, data.termId)) {
    throw new PreconditionFailedError(LOCKED);
  }

  const offered = await subjectsForClass(data.classId);
  if (!offered.some((subject) => subject.id === data.subjectId)) {
    throw new ValidationError([
      { path: 'subjectId', message: 'This class does not take that subject.' },
    ]);
  }
  const term = await db.term.findUnique({ where: { id: data.termId }, select: { id: true } });
  if (!term) throw new NotFoundError('Term');

  if (new Set(ids).size !== ids.length) {
    throw new ValidationError([{ path: 'rows', message: 'A student appears twice on the sheet.' }]);
  }
  const members = await db.student.findMany({
    where: { id: { in: ids }, classId: data.classId, deletedAt: null },
    select: { id: true },
  });
  if (members.length !== ids.length) {
    throw new ValidationError([
      {
        path: 'rows',
        message:
          'Some students on this sheet are not in this class. Reload the sheet and try again.',
      },
    ]);
  }
};

/**
 * One save at a time per sheet, so two people typing into it at once cannot
 * interleave, and none after publication: publishing a class takes its turn
 * too, so a score can never slip in between the check and the write.
 */
const holdSheet = async (
  tx: DbClient,
  data: { classId: string; termId: string },
): Promise<void> => {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`scores:${data.classId}:${data.termId}`}))`;
  const published = await tx.resultPublication.findUnique({
    where: { classId_termId: { classId: data.classId, termId: data.termId } },
    select: { id: true },
  });
  if (published) throw new PreconditionFailedError(LOCKED);
};

/**
 * Saves a list of rows, from an uploaded file. A blank means "not in this
 * file", never "erase", and is filled from what is stored at the moment of
 * saving, inside the lock: somebody may have entered that score since.
 * Erasing a score is done on the sheet itself, with saveScoreChanges.
 */
export const saveScoreSheet = async (
  actor: ServiceActor,
  input: unknown,
): Promise<{ saved: number; complete: number }> => {
  const data = parseWith(scoreSheetSchema, input);

  await assertSheetEditable(
    actor,
    data,
    data.rows.map((row) => row.studentId),
  );
  const ids = data.rows.map((row) => row.studentId);

  return db.$transaction(async (tx) => {
    await holdSheet(tx, data);
    const existing = await tx.scoreEntry.findMany({
      where: { termId: data.termId, subjectId: data.subjectId, studentId: { in: ids } },
      select: { studentId: true, ca1: true, ca2: true, exam: true },
    });
    const previous = new Map(existing.map((row) => [row.studentId, row]));

    const changes: { studentId: string; before: unknown; after: unknown }[] = [];
    let complete = 0;

    for (const sent of data.rows) {
      const before = previous.get(sent.studentId);
      const row = {
        studentId: sent.studentId,
        ca1: sent.ca1 ?? before?.ca1 ?? null,
        ca2: sent.ca2 ?? before?.ca2 ?? null,
        exam: sent.exam ?? before?.exam ?? null,
      };
      const { total, grade } = computeResult(row);
      if (total !== null) complete += 1;
      const unchanged =
        before && before.ca1 === row.ca1 && before.ca2 === row.ca2 && before.exam === row.exam;
      if (unchanged) continue;
      if (!before && row.ca1 === null && row.ca2 === null && row.exam === null) continue;

      await tx.scoreEntry.upsert({
        where: {
          studentId_subjectId_termId: {
            studentId: row.studentId,
            subjectId: data.subjectId,
            termId: data.termId,
          },
        },
        create: {
          studentId: row.studentId,
          subjectId: data.subjectId,
          termId: data.termId,
          classId: data.classId,
          ca1: row.ca1,
          ca2: row.ca2,
          exam: row.exam,
          total,
          grade,
          enteredById: actor.id,
        },
        update: {
          ca1: row.ca1,
          ca2: row.ca2,
          exam: row.exam,
          total,
          grade,
          classId: data.classId,
          enteredById: actor.id,
        },
      });
      changes.push({
        studentId: row.studentId,
        before: before ? { ca1: before.ca1, ca2: before.ca2, exam: before.exam } : null,
        after: { ca1: row.ca1, ca2: row.ca2, exam: row.exam },
      });
    }

    if (changes.length > 0) {
      await recordAudit(
        {
          actor: auditActorFor(actor),
          action: 'SCORES_SAVED',
          entityType: 'ScoreSheet',
          entityId: `${data.classId}:${data.subjectId}:${data.termId}`.slice(0, 64),
          entityLabel: `${changes.length} score row(s)`,
          before: Object.fromEntries(changes.map((change) => [change.studentId, change.before])),
          after: Object.fromEntries(changes.map((change) => [change.studentId, change.after])),
          ...auditContextFor(actor),
        },
        tx,
      );
    }
    return { saved: changes.length, complete };
  });
};

export type ScoreConflict = {
  studentId: string;
  part: ScoreComponent;
  /** What is stored now, put there by somebody else. */
  current: number | null;
};

/**
 * Saves single scores, as a teacher types them. Only the cells sent are
 * touched, so an old tab can never put back a whole sheet of old scores, and
 * a score somebody else changed in the meantime is reported, not overwritten.
 */
export const saveScoreChanges = async (
  actor: ServiceActor,
  input: unknown,
): Promise<{ saved: number; conflicts: ScoreConflict[] }> => {
  const data = parseWith(scoreChangesSchema, input);
  const ids = [...new Set(data.changes.map((change) => change.studentId))];
  await assertSheetEditable(actor, data, ids);

  return db.$transaction(async (tx) => {
    await holdSheet(tx, data);
    const existing = await tx.scoreEntry.findMany({
      where: { termId: data.termId, subjectId: data.subjectId, studentId: { in: ids } },
      select: { studentId: true, ca1: true, ca2: true, exam: true },
    });
    const stored = new Map(existing.map((row) => [row.studentId, row]));
    const conflicts: ScoreConflict[] = [];
    const next = new Map<string, ScoreInput>();
    let saved = 0;

    for (const change of data.changes) {
      const before = stored.get(change.studentId) ?? { ca1: null, ca2: null, exam: null };
      const current = before[change.part];
      if (current === change.value) continue;
      if (current !== change.was) {
        conflicts.push({ studentId: change.studentId, part: change.part, current });
        continue;
      }
      const row = next.get(change.studentId) ?? {
        ca1: before.ca1,
        ca2: before.ca2,
        exam: before.exam,
      };
      row[change.part] = change.value;
      next.set(change.studentId, row);
      saved += 1;
    }

    for (const [studentId, row] of next) {
      const result = computeResult(row);
      await tx.scoreEntry.upsert({
        where: {
          studentId_subjectId_termId: {
            studentId,
            subjectId: data.subjectId,
            termId: data.termId,
          },
        },
        create: {
          studentId,
          subjectId: data.subjectId,
          termId: data.termId,
          classId: data.classId,
          ...row,
          ...result,
          enteredById: actor.id,
        },
        update: { ...row, ...result, classId: data.classId, enteredById: actor.id },
      });
    }

    if (next.size > 0) {
      const pick = (row: ScoreInput | undefined) =>
        row ? { ca1: row.ca1, ca2: row.ca2, exam: row.exam } : null;
      await recordAudit(
        {
          actor: auditActorFor(actor),
          action: 'SCORES_SAVED',
          entityType: 'ScoreSheet',
          entityId: `${data.classId}:${data.subjectId}:${data.termId}`.slice(0, 64),
          entityLabel: `${saved} score(s)`,
          before: Object.fromEntries([...next.keys()].map((id) => [id, pick(stored.get(id))])),
          after: Object.fromEntries([...next].map(([id, row]) => [id, pick(row)])),
          ...auditContextFor(actor),
        },
        tx,
      );
    }
    return { saved, conflicts };
  });
};

export const setPublication = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'result.publish');
  const data = parseWith(publicationSchema, input);
  let newlyPublished = false;
  const outcome = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`scores:${data.classId}:${data.termId}`}))`;
    const [schoolClass, term] = await Promise.all([
      tx.schoolClass.findUnique({ where: { id: data.classId }, select: { name: true } }),
      tx.term.findUnique({
        where: { id: data.termId },
        include: { session: { select: { name: true } } },
      }),
    ]);
    if (!schoolClass) throw new NotFoundError('Class');
    if (!term) throw new NotFoundError('Term');
    const label = `${schoolClass.name}, ${TERM_LABEL[term.name]} ${term.session.name}`;

    const existing = await tx.resultPublication.findUnique({
      where: { classId_termId: { classId: data.classId, termId: data.termId } },
    });
    if (data.published && !existing) {
      await tx.resultPublication.create({
        data: { classId: data.classId, termId: data.termId, publishedById: actor.id },
      });
      newlyPublished = true;
      await recordAudit(
        {
          actor: auditActorFor(actor),
          action: 'PUBLISH',
          entityType: 'ResultPublication',
          entityLabel: label,
          after: data,
          ...auditContextFor(actor),
        },
        tx,
      );
    } else if (!data.published && existing) {
      await tx.resultPublication.delete({ where: { id: existing.id } });
      await recordAudit(
        {
          actor: auditActorFor(actor),
          action: 'UNPUBLISH',
          entityType: 'ResultPublication',
          entityLabel: label,
          before: { publishedAt: existing.publishedAt },
          ...auditContextFor(actor),
        },
        tx,
      );
      return { published: data.published, withdrew: label, newlyPublished };
    }
    return { published: data.published, withdrew: null, newlyPublished };
  });
  if (outcome.withdrew) {
    await alertSecurityEvent(actor, {
      title: `results withdrawn for ${outcome.withdrew}`,
      detail: `Published results for ${outcome.withdrew} were withdrawn. Students can no longer see them until they are published again.`,
    });
  }
  return { published: outcome.published, newlyPublished: outcome.newlyPublished };
};

/**
 * Tells each family that a report card is ready (recommendation 26): linked
 * parent accounts by their own preference, otherwise the contact details on
 * the student record. Called after the publish response has gone back.
 */
export const notifyResultsPublished = async (classId: string, termId: string) => {
  const [term, students] = await Promise.all([
    db.term.findUnique({ where: { id: termId }, include: { session: { select: { name: true } } } }),
    db.student.findMany({
      where: { classId, deletedAt: null, status: 'ACTIVE' },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        guardianName: true,
        guardianPhone: true,
        guardianEmail: true,
        guardians: {
          where: { guardian: { deletedAt: null } },
          select: {
            guardian: {
              select: {
                firstName: true,
                lastName: true,
                email: true,
                phone: true,
                preferredChannel: true,
                passwordHash: true,
              },
            },
          },
        },
      },
    }),
  ]);
  if (!term) return 0;
  const termLabel = `${TERM_LABEL[term.name]} ${term.session.name}`;
  const base = serverEnv.APP_URL.replace(/\/$/, '');
  const jobs = students.flatMap((student): NotifyJob[] => {
    const name = `${student.firstName} ${student.lastName}`;
    const subject = { type: 'Student', id: student.id };
    const linked = student.guardians.map((entry) => entry.guardian);
    if (linked.length > 0) {
      return linked.map((guardian) => ({
        recipient: {
          name: guardian.firstName,
          email: guardian.email,
          phone: guardian.phone,
          preferred: guardian.preferredChannel,
        },
        params: {
          guardian: guardian.firstName,
          student: name,
          term: termLabel,
          url: `${base}${guardian.passwordHash ? '/parent' : '/parent/login'}`,
        },
        subject,
      }));
    }
    return [
      {
        recipient: {
          name: student.guardianName,
          email: student.guardianEmail,
          phone: student.guardianPhone,
        },
        params: {
          guardian: student.guardianName,
          student: name,
          term: termLabel,
          url: `${base}/portal`,
        },
        subject,
      },
    ];
  });
  return notifyMany(jobs, 'results_published');
};

/** Completion of every subject sheet for a class and term, for the publish screen. */
export const getClassProgress = async (actor: ServiceActor, classId: string, termId: string) => {
  assertCan(actor, 'result.read');
  const [subjects, students, counts, published] = await Promise.all([
    subjectsForClass(classId),
    db.student.count({ where: { classId, deletedAt: null, status: 'ACTIVE' } }),
    db.scoreEntry.groupBy({
      by: ['subjectId'],
      where: { classId, termId, total: { not: null } },
      _count: { _all: true },
    }),
    isPublished(classId, termId),
  ]);
  const completeBySubject = new Map(counts.map((row) => [row.subjectId, row._count._all]));
  return {
    published,
    students,
    subjects: subjects.map((subject) => ({
      id: subject.id,
      name: subject.name,
      complete: completeBySubject.get(subject.id) ?? 0,
    })),
  };
};

// ── Report cards and broadsheets ────────────────────────────────────────────

type RankedStudent = { studentId: string; average: number | null };

/** Competition ranking: equal averages share a position (1, 1, 3). */
export const rankByAverage = (students: RankedStudent[]): Map<string, number> => {
  const ranked = students
    .filter(
      (student): student is { studentId: string; average: number } => student.average !== null,
    )
    .sort((a, b) => b.average - a.average);
  const positions = new Map<string, number>();
  ranked.forEach((student, index) => {
    const previous = ranked[index - 1];
    const position =
      previous && previous.average === student.average
        ? (positions.get(previous.studentId) ?? index + 1)
        : index + 1;
    positions.set(student.studentId, position);
  });
  return positions;
};

export const getClassBroadsheet = async (classId: string, termId: string) => {
  const [subjects, students, scores] = await Promise.all([
    subjectsForClass(classId),
    db.student.findMany({
      where: { classId, deletedAt: null },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      select: { id: true, admissionNumber: true, firstName: true, lastName: true },
    }),
    db.scoreEntry.findMany({
      where: { classId, termId },
      select: { studentId: true, subjectId: true, total: true, grade: true },
    }),
  ]);

  const cell = new Map(scores.map((score) => [`${score.studentId}:${score.subjectId}`, score]));
  const rows = students.map((student) => {
    const totals = subjects.map(
      (subject) => cell.get(`${student.id}:${subject.id}`)?.total ?? null,
    );
    return {
      studentId: student.id,
      admissionNumber: student.admissionNumber,
      name: `${student.lastName}, ${student.firstName}`,
      totals,
      average: averageOf(totals),
    };
  });
  const positions = rankByAverage(rows);

  const subjectAverages = subjects.map((_subject, index) =>
    averageOf(rows.map((row) => row.totals[index] ?? null)),
  );
  return {
    subjects: subjects.map((subject) => ({
      id: subject.id,
      name: subject.name,
      code: subject.code,
    })),
    subjectAverages,
    rows: rows.map((row) => ({ ...row, position: positions.get(row.studentId) ?? null })),
    classSize: students.length,
  };
};

export type ReportCard = {
  student: { id: string; name: string; admissionNumber: string; gender: string };
  className: string;
  termLabel: string;
  published: boolean;
  subjects: {
    name: string;
    ca1: number | null;
    ca2: number | null;
    exam: number | null;
    total: number | null;
    grade: string | null;
    remark: string | null;
    classAverage: number | null;
  }[];
  average: number | null;
  position: number | null;
  classSize: number;
  credits: number;
};

/**
 * One student's report for one term. With `requirePublished` (the student
 * portal), an unpublished term is reported as not found, so students cannot
 * read provisional scores by guessing a term id.
 */
export const getReportCard = async (
  studentId: string,
  termId: string,
  options: { requirePublished: boolean },
): Promise<ReportCard> => {
  const [student, term] = await Promise.all([
    db.student.findFirst({
      where: { id: studentId, deletedAt: null },
      select: { id: true, firstName: true, lastName: true, admissionNumber: true, gender: true },
    }),
    db.term.findUnique({ where: { id: termId }, include: { session: { select: { name: true } } } }),
  ]);
  if (!student || !term) throw new NotFoundError('Report');

  // The class the student sat this term in comes from their scores, not their current class.
  const anyScore = await db.scoreEntry.findFirst({
    where: { studentId, termId },
    select: { classId: true },
  });
  if (!anyScore) throw new NotFoundError('Report');
  const classId = anyScore.classId;

  const published = await isPublished(classId, termId);
  if (options.requirePublished && !published) throw new NotFoundError('Report');

  const [schoolClass, broadsheet, scores] = await Promise.all([
    db.schoolClass.findUnique({ where: { id: classId }, select: { name: true } }),
    getClassBroadsheet(classId, termId),
    db.scoreEntry.findMany({
      where: { studentId, termId },
      select: { subjectId: true, ca1: true, ca2: true, exam: true, total: true, grade: true },
    }),
  ]);
  const scoreBySubject = new Map(scores.map((score) => [score.subjectId, score]));
  const mine = broadsheet.rows.find((row) => row.studentId === studentId);

  const subjects = broadsheet.subjects
    .map((subject, index) => {
      const score = scoreBySubject.get(subject.id);
      return {
        name: subject.name,
        ca1: score?.ca1 ?? null,
        ca2: score?.ca2 ?? null,
        exam: score?.exam ?? null,
        total: score?.total ?? null,
        grade: score?.grade ?? null,
        remark:
          score?.total !== null && score?.total !== undefined ? gradeFor(score.total).remark : null,
        classAverage: broadsheet.subjectAverages[index] ?? null,
      };
    })
    .filter((subject) => subject.ca1 !== null || subject.ca2 !== null || subject.exam !== null);

  return {
    student: {
      id: student.id,
      name: `${student.firstName} ${student.lastName}`,
      admissionNumber: student.admissionNumber,
      gender: student.gender,
    },
    className: schoolClass?.name ?? '',
    termLabel: `${TERM_LABEL[term.name]}, ${term.session.name}`,
    published,
    subjects,
    average: mine?.average ?? null,
    position: mine?.position ?? null,
    classSize: broadsheet.classSize,
    credits: subjects.filter((subject) => subject.total !== null && gradeFor(subject.total).credit)
      .length,
  };
};

/** Terms a student can open in the portal: they have scores and the class's result is published. */
export const listPublishedTermsForStudent = async (studentId: string) => {
  const entries = await db.scoreEntry.findMany({
    where: { studentId },
    distinct: ['termId', 'classId'],
    select: {
      termId: true,
      classId: true,
      term: { include: { session: { select: { name: true } } } },
    },
  });
  if (entries.length === 0) return [];
  const publications = await db.resultPublication.findMany({
    where: { OR: entries.map((entry) => ({ classId: entry.classId, termId: entry.termId })) },
    select: { classId: true, termId: true, publishedAt: true },
  });
  const publishedKeys = new Map(
    publications.map((row) => [`${row.classId}:${row.termId}`, row.publishedAt]),
  );
  return entries
    .filter((entry) => publishedKeys.has(`${entry.classId}:${entry.termId}`))
    .map((entry) => ({
      termId: entry.termId,
      label: `${TERM_LABEL[entry.term.name]}, ${entry.term.session.name}`,
      startsOn: entry.term.startsOn,
      publishedAt: publishedKeys.get(`${entry.classId}:${entry.termId}`) ?? null,
    }))
    .sort((a, b) => b.startsOn.getTime() - a.startsOn.getTime());
};

export const exportBroadsheet = async (actor: ServiceActor, classId: string, termId: string) => {
  assertCan(actor, 'result.export');
  const sheet = await getClassBroadsheet(classId, termId);
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'EXPORTED',
    entityType: 'ScoreSheet',
    entityId: `${classId}:${termId}`.slice(0, 64),
    entityLabel: `Broadsheet, ${sheet.classSize} students`,
    ...auditContextFor(actor),
  });
  return sheet;
};
