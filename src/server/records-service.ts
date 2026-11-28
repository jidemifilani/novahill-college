import 'server-only';

import { NotFoundError } from '@/lib/api/errors';
import { recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { TERM_LABEL } from '@/lib/labels';
import { assertCan } from '@/lib/rbac/guard';
import type { Prisma } from '@/generated/prisma/client';

import { getCurrentTerm } from './academic-service';
import { alertSecurityEvent } from './security-alerts';
import { studentPhotoUrl } from './student-photo-service';
import { auditActorFor, auditContextFor, type Paginated, type ServiceActor } from './types';

/**
 * The records archive: every student the school has ever had, present and
 * past, with their class in each session. Archived (deleted) records stay
 * here too, so a former student's details can be found decades later.
 */

export const RECORD_SHOW_VALUES = ['all', 'current', 'left', 'archived'] as const;
export type RecordShow = (typeof RECORD_SHOW_VALUES)[number];

export type RecordFilters = {
  q?: string | undefined;
  sessionId?: string | undefined;
  classLabel?: string | undefined;
  show?: RecordShow | undefined;
};

const whereFor = (filters: RecordFilters): Prisma.StudentWhereInput => {
  const q = filters.q?.trim();
  const show = filters.show ?? 'all';
  return {
    ...(show === 'current'
      ? { deletedAt: null, status: { in: ['ACTIVE', 'SUSPENDED'] } }
      : show === 'left'
        ? { deletedAt: null, status: { in: ['GRADUATED', 'WITHDRAWN'] } }
        : show === 'archived'
          ? { deletedAt: { not: null } }
          : {}),
    ...(filters.sessionId
      ? {
          classHistory: {
            some: {
              sessionId: filters.sessionId,
              ...(filters.classLabel ? { classLabel: filters.classLabel } : {}),
            },
          },
        }
      : {}),
    ...(q
      ? {
          OR: [
            { firstName: { contains: q, mode: 'insensitive' } },
            { lastName: { contains: q, mode: 'insensitive' } },
            { middleName: { contains: q, mode: 'insensitive' } },
            { admissionNumber: { contains: q.toUpperCase() } },
            { guardianName: { contains: q, mode: 'insensitive' } },
            { guardianPhone: { contains: q } },
          ],
        }
      : {}),
  };
};

export type RecordListItem = {
  id: string;
  admissionNumber: string;
  name: string;
  photoUrl: string | null;
  status: string;
  archived: boolean;
  classInSession: string | null;
  currentClass: string | null;
  firstSession: string | null;
  lastSession: string | null;
  enrolledOn: Date;
  leftOn: Date | null;
};

export const listRecords = async (
  actor: ServiceActor,
  filters: RecordFilters & { page: number; pageSize: number },
): Promise<Paginated<RecordListItem>> => {
  assertCan(actor, 'student.read');
  const where = whereFor(filters);
  const [total, rows] = await Promise.all([
    db.student.count({ where }),
    db.student.findMany({
      where,
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
      select: {
        id: true,
        admissionNumber: true,
        firstName: true,
        middleName: true,
        lastName: true,
        status: true,
        photoFileId: true,
        deletedAt: true,
        enrolledOn: true,
        leftOn: true,
        class: { select: { name: true } },
        classHistory: {
          orderBy: { session: { startsOn: 'asc' } },
          select: { sessionId: true, classLabel: true, session: { select: { name: true } } },
        },
      },
    }),
  ]);
  return {
    total,
    page: filters.page,
    pageSize: filters.pageSize,
    items: rows.map((row) => ({
      id: row.id,
      admissionNumber: row.admissionNumber,
      name: [row.lastName, row.firstName, row.middleName].filter(Boolean).join(' '),
      photoUrl: studentPhotoUrl(row.id, row.photoFileId),
      status: row.status,
      archived: row.deletedAt !== null,
      classInSession: filters.sessionId
        ? (row.classHistory.find((entry) => entry.sessionId === filters.sessionId)?.classLabel ??
          null)
        : null,
      currentClass: row.class?.name ?? null,
      firstSession: row.classHistory[0]?.session.name ?? null,
      lastSession: row.classHistory.at(-1)?.session.name ?? null,
      enrolledOn: row.enrolledOn,
      leftOn: row.leftOn,
    })),
  };
};

/** Sessions, newest first, and the classes recorded in one of them. */
export const recordFilterOptions = async (sessionId?: string) => {
  const [sessions, classes] = await Promise.all([
    db.academicSession.findMany({
      orderBy: { startsOn: 'desc' },
      select: { id: true, name: true },
    }),
    sessionId
      ? db.studentClassHistory.findMany({
          where: { sessionId },
          distinct: ['classLabel'],
          orderBy: { classLabel: 'asc' },
          select: { classLabel: true },
        })
      : [],
  ]);
  return { sessions, classes: classes.map((row) => row.classLabel) };
};

/** Everything the school holds on one student, for the printable record sheet. */
export const getStudentRecord = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'student.read');
  const student = await db.student.findUnique({
    where: { id },
    include: {
      class: { select: { name: true } },
      application: { select: { id: true, reference: true, createdAt: true } },
      guardians: {
        select: {
          relationship: true,
          guardian: { select: { firstName: true, lastName: true, email: true, phone: true } },
        },
      },
      classHistory: {
        orderBy: { session: { startsOn: 'asc' } },
        select: { classLabel: true, status: true, session: { select: { name: true } } },
      },
    },
  });
  if (!student) throw new NotFoundError('Student');

  const [scores, reports, invoices, publications] = await Promise.all([
    db.scoreEntry.findMany({
      where: { studentId: id },
      select: {
        termId: true,
        classId: true,
        total: true,
        class: { select: { name: true } },
        term: { select: { name: true, startsOn: true, session: { select: { name: true } } } },
      },
    }),
    db.termReport.findMany({
      where: { studentId: id },
      select: { termId: true, daysOpened: true, daysPresent: true },
    }),
    db.invoice.findMany({
      where: { studentId: id, status: { not: 'VOID' } },
      select: { termId: true, number: true, totalKobo: true, paidKobo: true, status: true },
    }),
    db.resultPublication.findMany({ select: { classId: true, termId: true } }),
  ]);

  const published = new Set(publications.map((row) => `${row.classId}:${row.termId}`));
  const reportByTerm = new Map(reports.map((row) => [row.termId, row]));
  const invoiceByTerm = new Map(invoices.map((row) => [row.termId, row]));
  const terms = new Map<
    string,
    {
      termId: string;
      label: string;
      startsOn: Date;
      className: string;
      published: boolean;
      totals: number[];
    }
  >();
  for (const score of scores) {
    const entry = terms.get(score.termId) ?? {
      termId: score.termId,
      label: `${TERM_LABEL[score.term.name]}, ${score.term.session.name}`,
      startsOn: score.term.startsOn,
      className: score.class.name,
      published: published.has(`${score.classId}:${score.termId}`),
      totals: [],
    };
    if (score.total !== null) entry.totals.push(score.total);
    terms.set(score.termId, entry);
  }
  const results = [...terms.values()]
    .sort((a, b) => a.startsOn.getTime() - b.startsOn.getTime())
    .map((term) => {
      const report = reportByTerm.get(term.termId);
      const invoice = invoiceByTerm.get(term.termId);
      return {
        termId: term.termId,
        label: term.label,
        className: term.className,
        published: term.published,
        subjects: term.totals.length,
        average:
          term.totals.length > 0
            ? Math.round(
                (term.totals.reduce((sum, value) => sum + value, 0) / term.totals.length) * 10,
              ) / 10
            : null,
        attendance:
          report?.daysOpened && report.daysPresent !== null
            ? `${report.daysPresent} of ${report.daysOpened} days`
            : null,
        fees: invoice
          ? {
              number: invoice.number,
              totalKobo: invoice.totalKobo,
              paidKobo: invoice.paidKobo,
              status: invoice.status,
            }
          : null,
      };
    });

  const { passwordHash: _hidden, ...safe } = student;
  return {
    ...safe,
    photoUrl: studentPhotoUrl(student.id, student.photoFileId),
    results,
  };
};

export type StudentRecord = Awaited<ReturnType<typeof getStudentRecord>>;

/** ID cards: one student, or every current student of a class. */
export const idCardsFor = async (
  actor: ServiceActor,
  target: { studentId?: string | undefined; classId?: string | undefined },
) => {
  assertCan(actor, 'student.read');
  const [students, term] = await Promise.all([
    db.student.findMany({
      where: target.studentId
        ? { id: target.studentId, deletedAt: null }
        : {
            classId: target.classId ?? '00000000-0000-0000-0000-000000000000',
            deletedAt: null,
            status: 'ACTIVE',
          },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      select: {
        id: true,
        admissionNumber: true,
        firstName: true,
        middleName: true,
        lastName: true,
        bloodGroup: true,
        genotype: true,
        guardianPhone: true,
        photoFileId: true,
        house: true,
        class: { select: { name: true } },
      },
    }),
    getCurrentTerm(),
  ]);
  return {
    session: term?.session.name ?? '',
    cards: students.map((student) => ({
      id: student.id,
      name: [student.firstName, student.middleName, student.lastName].filter(Boolean).join(' '),
      admissionNumber: student.admissionNumber,
      className: student.class?.name ?? 'Not placed',
      house: student.house,
      bloodGroup: student.bloodGroup,
      genotype: student.genotype,
      guardianPhone: student.guardianPhone,
      photoUrl: studentPhotoUrl(student.id, student.photoFileId),
    })),
  };
};

/** The archive as CSV: everything except health notes, which stay in the system. */
export const exportRecords = async (actor: ServiceActor, filters: RecordFilters) => {
  assertCan(actor, 'student.export');
  const rows = await db.student.findMany({
    where: whereFor(filters),
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    take: 20_000,
    select: {
      admissionNumber: true,
      lastName: true,
      firstName: true,
      middleName: true,
      gender: true,
      dateOfBirth: true,
      status: true,
      deletedAt: true,
      house: true,
      stateOfOrigin: true,
      lga: true,
      religion: true,
      bloodGroup: true,
      genotype: true,
      previousSchool: true,
      guardianName: true,
      guardianPhone: true,
      guardianEmail: true,
      address: true,
      enrolledOn: true,
      leftOn: true,
      leavingNote: true,
      class: { select: { name: true } },
      classHistory: {
        orderBy: { session: { startsOn: 'asc' } },
        select: { classLabel: true, session: { select: { name: true } } },
      },
    },
  });
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'EXPORTED',
    entityType: 'StudentRecord',
    entityLabel: `${rows.length} student records`,
    after: { filters },
    ...auditContextFor(actor),
  });
  await alertSecurityEvent(actor, {
    title: 'student records archive exported',
    detail: `${rows.length} student records (with guardian contact details and addresses) were downloaded as CSV.`,
  });
  return rows;
};
