import 'server-only';

import QRCode from 'qrcode';

import { ForbiddenError, NotFoundError, PreconditionFailedError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { keyedHash } from '@/lib/auth/secret-box';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { TERM_LABEL } from '@/lib/labels';
import { RATING_KEYS } from '@/lib/report-ratings';
import { assertCan, can } from '@/lib/rbac/guard';
import { remarksSheetSchema } from '@/lib/validation/admin';
import type { Prisma } from '@/generated/prisma/client';

import { attendanceSummary } from './attendance-service';
import { getClassBroadsheet } from './result-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * The rest of the report card (recommendations 31, 32 and 33): the form
 * teacher's remark, conduct and skills ratings, attendance, the principal's
 * remark, the next-term date and a QR code anyone can scan to confirm the
 * card is genuine.
 */

// ── Who may write what ──────────────────────────────────────────────────────

const isFormTeacher = async (actor: ServiceActor, classId: string) =>
  (await db.schoolClass.count({ where: { id: classId, formTeacherId: actor.id } })) > 0;

/** Form teachers write their own class; result.enter_any covers every class. */
export const canWriteTeacherPart = async (actor: ServiceActor, classId: string) =>
  can(actor, 'report.comment') &&
  (can(actor, 'result.enter_any') || (await isFormTeacher(actor, classId)));

/** The principal's remark belongs to whoever may publish results. */
export const canWritePrincipalPart = (actor: ServiceActor) =>
  can(actor, 'report.comment') && can(actor, 'result.publish');

// ── The remarks sheet ───────────────────────────────────────────────────────

export const getRemarksSheet = async (actor: ServiceActor, classId: string, termId: string) => {
  assertCan(actor, 'result.read');
  const [schoolClass, term, published] = await Promise.all([
    db.schoolClass.findUnique({ where: { id: classId }, select: { id: true, name: true } }),
    db.term.findUnique({ where: { id: termId }, include: { session: { select: { name: true } } } }),
    db.resultPublication.count({ where: { classId, termId } }),
  ]);
  if (!schoolClass || !term) throw new NotFoundError('Class or term');
  const [students, reports, teacher, broadsheet, register] = await Promise.all([
    db.student.findMany({
      where: { classId, deletedAt: null, status: 'ACTIVE' },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      select: { id: true, firstName: true, lastName: true, admissionNumber: true },
    }),
    db.termReport.findMany({ where: { classId, termId } }),
    canWriteTeacherPart(actor, classId),
    getClassBroadsheet(classId, termId),
    db.attendanceRecord.groupBy({
      by: ['studentId', 'status'],
      where: { classId, date: { gte: term.startsOn, lte: term.endsOn } },
      _count: { _all: true },
    }),
  ]);
  const byStudent = new Map(reports.map((report) => [report.studentId, report]));
  const averages = new Map(broadsheet.rows.map((row) => [row.studentId, row.average]));
  // Days in the register: opened is every day marked, present includes late.
  const days = new Map<string, { opened: number; present: number }>();
  for (const row of register) {
    const entry = days.get(row.studentId) ?? { opened: 0, present: 0 };
    entry.opened += row._count._all;
    if (row.status === 'PRESENT' || row.status === 'LATE') entry.present += row._count._all;
    days.set(row.studentId, entry);
  }
  return {
    classId,
    className: schoolClass.name,
    termId,
    termLabel: `${TERM_LABEL[term.name]}, ${term.session.name}`,
    published: published > 0,
    canTeacher: teacher && published === 0,
    canPrincipal: canWritePrincipalPart(actor) && published === 0,
    /** The most days anyone has in the register: how often the school opened. */
    registerOpened: Math.max(0, ...[...days.values()].map((entry) => entry.opened)),
    rows: students.map((student) => {
      const report = byStudent.get(student.id);
      const ratings = (report?.ratings ?? {}) as Record<string, number | null>;
      return {
        studentId: student.id,
        name: `${student.lastName}, ${student.firstName}`,
        admissionNumber: student.admissionNumber,
        teacherRemark: report?.teacherRemark ?? '',
        principalRemark: report?.principalRemark ?? '',
        ratings,
        daysOpened: report?.daysOpened ?? null,
        daysPresent: report?.daysPresent ?? null,
        average: averages.get(student.id) ?? null,
        registerPresent: days.get(student.id)?.present ?? null,
      };
    }),
  };
};

export const saveRemarksSheet = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'report.comment');
  const data = parseWith(remarksSheetSchema, input);
  const [teacher, principal, published] = await Promise.all([
    canWriteTeacherPart(actor, data.classId),
    Promise.resolve(canWritePrincipalPart(actor)),
    db.resultPublication.count({ where: { classId: data.classId, termId: data.termId } }),
  ]);
  if (!teacher && !principal) {
    throw new ForbiddenError(
      "Only this class's form teacher (or the principal) can write these remarks.",
    );
  }
  if (published > 0) {
    throw new PreconditionFailedError(
      'These results are published, so the report cards are locked. Withdraw the publication to make changes.',
    );
  }
  const members = new Set(
    (
      await db.student.findMany({
        where: { classId: data.classId, deletedAt: null },
        select: { id: true },
      })
    ).map((student) => student.id),
  );

  let saved = 0;
  await db.$transaction(async (tx) => {
    for (const row of data.rows) {
      if (!members.has(row.studentId)) continue;
      const ratings = Object.fromEntries(
        Object.entries(row.ratings ?? {}).filter(([key]) =>
          (RATING_KEYS as string[]).includes(key),
        ),
      );
      const teacherPart = teacher
        ? {
            teacherRemark: row.teacherRemark ?? null,
            ratings: ratings as Prisma.InputJsonValue,
            daysOpened: row.daysOpened,
            daysPresent: row.daysPresent,
          }
        : {};
      const principalPart = principal ? { principalRemark: row.principalRemark ?? null } : {};
      await tx.termReport.upsert({
        where: { studentId_termId: { studentId: row.studentId, termId: data.termId } },
        create: {
          studentId: row.studentId,
          termId: data.termId,
          classId: data.classId,
          updatedById: actor.id,
          ...teacherPart,
          ...principalPart,
        },
        update: { updatedById: actor.id, ...teacherPart, ...principalPart },
      });
      saved += 1;
    }
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'TermReport',
        entityId: data.classId,
        entityLabel: 'Report-card remarks',
        after: { termId: data.termId, students: saved, teacher, principal },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
  return { saved };
};

// ── Report card extras ──────────────────────────────────────────────────────

const VERIFY_PURPOSE = 'report-card-verification';

export const verificationCode = (studentId: string, termId: string) =>
  keyedHash(`${studentId}:${termId}`, serverEnv.AUTH_SECRET, VERIFY_PURPOSE).slice(0, 20);

export const verificationUrl = (studentId: string, termId: string) =>
  `${serverEnv.APP_URL.replace(/\/$/, '')}/verify/report/${termId}/${studentId}/${verificationCode(studentId, termId)}`;

export const getReportExtras = async (studentId: string, termId: string) => {
  const [report, term] = await Promise.all([
    db.termReport.findUnique({ where: { studentId_termId: { studentId, termId } } }),
    db.term.findUnique({ where: { id: termId }, select: { startsOn: true, endsOn: true } }),
  ]);
  // No days typed on the remarks sheet: count them from the daily register.
  const register =
    term && (report?.daysOpened ?? null) === null
      ? await attendanceSummary(studentId, term.startsOn, term.endsOn)
      : null;
  const next = term
    ? await db.term.findFirst({
        where: { startsOn: { gt: term.startsOn } },
        orderBy: { startsOn: 'asc' },
        select: { startsOn: true },
      })
    : null;
  const url = verificationUrl(studentId, termId);
  const svg = await QRCode.toString(url, {
    type: 'svg',
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#ffffff' },
  });
  return {
    teacherRemark: report?.teacherRemark ?? null,
    principalRemark: report?.principalRemark ?? null,
    ratings: (report?.ratings ?? {}) as Record<string, number | null>,
    daysOpened: report?.daysOpened ?? (register?.days ? register.days : null),
    daysPresent: report?.daysPresent ?? (register?.days ? register.present + register.late : null),
    nextTermBegins: next?.startsOn ?? null,
    verification: {
      url,
      qrDataUri: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
    },
  };
};

export type ReportExtras = Awaited<ReturnType<typeof getReportExtras>>;

/**
 * What a scanned QR code shows: enough to confirm the card is genuine and
 * matches the paper in hand, nothing more. Only published results verify.
 */
export const verifyReportCard = async (termId: string, studentId: string, code: string) => {
  const expected = verificationCode(studentId, termId);
  if (code.length !== expected.length || code !== expected) return null;
  const [student, term] = await Promise.all([
    db.student.findUnique({
      where: { id: studentId },
      select: { firstName: true, lastName: true, admissionNumber: true },
    }),
    db.term.findUnique({ where: { id: termId }, include: { session: { select: { name: true } } } }),
  ]);
  if (!student || !term) return null;
  const score = await db.scoreEntry.findFirst({
    where: { studentId, termId },
    select: { classId: true },
  });
  if (!score) return null;
  const publication = await db.resultPublication.findUnique({
    where: { classId_termId: { classId: score.classId, termId } },
    include: { class: { select: { name: true } } },
  });
  if (!publication) return null;
  return {
    name: `${student.firstName} ${student.lastName}`,
    admissionNumber: student.admissionNumber,
    className: publication.class.name,
    termLabel: `${TERM_LABEL[term.name]}, ${term.session.name}`,
    publishedAt: publication.publishedAt,
    studentId,
    termId,
  };
};
