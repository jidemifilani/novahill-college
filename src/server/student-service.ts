import 'server-only';

import { createHash } from 'node:crypto';

import { parseWith } from '@/lib/api/validate';

import { ConflictError, NotFoundError, PreconditionFailedError } from '@/lib/api/errors';
import { diffSnapshots, recordAudit } from '@/lib/audit';
import { generateTemporaryPassword, hashPassword } from '@/lib/auth/password';
import { revokeAllSessions } from '@/lib/auth/session';
import { db, type DbClient } from '@/lib/db';
import { isoDateToDate } from '@/lib/dates';
import { assertCan } from '@/lib/rbac/guard';
import { studentSchema } from '@/lib/validation/admin';
import type { Gender, Prisma, StudentStatus } from '@/generated/prisma/client';
import { SessionScope } from '@/generated/prisma/enums';

import { clearLockout } from './auth-service';
import { syncStudentHistory } from './class-history-service';
import { nextAdmissionNumber } from './counter';
import { photoFromApplication } from './student-photo-service';
import { alertSecurityEvent } from './security-alerts';
import { auditActorFor, auditContextFor, type Paginated, type ServiceActor } from './types';

/** Student records. Every function checks its own permission. */

const snapshot = (student: {
  firstName: string;
  middleName: string | null;
  lastName: string;
  gender: Gender;
  dateOfBirth: Date;
  classId: string | null;
  status: StudentStatus;
  house: string | null;
  guardianName: string;
  guardianPhone: string;
  guardianEmail: string | null;
  address: string | null;
  stateOfOrigin: string | null;
  lga: string | null;
  religion: string | null;
  bloodGroup: string | null;
  genotype: string | null;
  previousSchool: string | null;
  medicalNotes: string | null;
  leftOn: Date | null;
  leavingNote: string | null;
}) => ({
  firstName: student.firstName,
  middleName: student.middleName,
  lastName: student.lastName,
  gender: student.gender,
  dateOfBirth: student.dateOfBirth.toISOString().slice(0, 10),
  classId: student.classId,
  status: student.status,
  house: student.house,
  guardianName: student.guardianName,
  guardianPhone: student.guardianPhone,
  guardianEmail: student.guardianEmail,
  address: student.address,
  stateOfOrigin: student.stateOfOrigin,
  lga: student.lga,
  religion: student.religion,
  bloodGroup: student.bloodGroup,
  genotype: student.genotype,
  previousSchool: student.previousSchool,
  // Health details stay out of the audit trail: a fingerprint shows they changed.
  medicalNotes: student.medicalNotes
    ? `changed (${createHash('sha256').update(student.medicalNotes).digest('hex').slice(0, 8)})`
    : null,
  leftOn: student.leftOn ? student.leftOn.toISOString().slice(0, 10) : null,
  leavingNote: student.leavingNote,
});

const LEFT_STATUSES: readonly StudentStatus[] = ['GRADUATED', 'WITHDRAWN'];

/** The record fields shared by create and update. */
const recordFields = (data: ReturnType<typeof studentSchema.parse>) => ({
  stateOfOrigin: data.stateOfOrigin ?? null,
  lga: data.lga ?? null,
  religion: data.religion ?? null,
  bloodGroup: data.bloodGroup ?? null,
  genotype: data.genotype ?? null,
  previousSchool: data.previousSchool ?? null,
  medicalNotes: data.medicalNotes ?? null,
  leavingNote: data.leavingNote ?? null,
});

export type StudentListItem = {
  id: string;
  admissionNumber: string;
  fullName: string;
  gender: Gender;
  className: string | null;
  status: StudentStatus;
  guardianPhone: string;
  lastLoginAt: Date | null;
};

export const listStudents = async (
  actor: ServiceActor,
  filters: { q?: string | undefined; classId?: string | undefined; page: number; pageSize: number },
): Promise<Paginated<StudentListItem>> => {
  assertCan(actor, 'student.read');
  const q = filters.q?.trim();
  const where: Prisma.StudentWhereInput = {
    deletedAt: null,
    ...(filters.classId ? { classId: filters.classId } : {}),
    ...(q
      ? {
          OR: [
            { firstName: { contains: q, mode: 'insensitive' } },
            { lastName: { contains: q, mode: 'insensitive' } },
            { admissionNumber: { contains: q.toUpperCase() } },
            { guardianName: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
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
        lastName: true,
        gender: true,
        status: true,
        guardianPhone: true,
        lastLoginAt: true,
        class: { select: { name: true } },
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
      fullName: `${row.lastName}, ${row.firstName}`,
      gender: row.gender,
      className: row.class?.name ?? null,
      status: row.status,
      guardianPhone: row.guardianPhone,
      lastLoginAt: row.lastLoginAt,
    })),
  };
};

export const getStudent = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'student.read');
  const student = await db.student.findFirst({
    where: { id, deletedAt: null },
    include: {
      class: { select: { id: true, name: true } },
      application: { select: { id: true, reference: true } },
    },
  });
  if (!student) throw new NotFoundError('Student');
  const { passwordHash: _hidden, ...safe } = student;
  return { ...safe, hasPassword: student.passwordHash !== null };
};

const assertClassHasRoom = async (client: DbClient, classId: string, excludeStudentId?: string) => {
  const schoolClass = await client.schoolClass.findUnique({
    where: { id: classId },
    select: {
      name: true,
      capacity: true,
      _count: {
        select: {
          students: {
            where: {
              deletedAt: null,
              status: 'ACTIVE',
              ...(excludeStudentId ? { id: { not: excludeStudentId } } : {}),
            },
          },
        },
      },
    },
  });
  if (!schoolClass) throw new NotFoundError('Class');
  if (schoolClass._count.students >= schoolClass.capacity) {
    throw new ConflictError(
      `${schoolClass.name} is full (${schoolClass.capacity} students). Choose another arm or raise its capacity.`,
      [{ path: 'classId', message: 'This class is full.' }],
    );
  }
};

/**
 * Creates a student with the next admission number and a temporary portal
 * password. Shared by manual entry and enrolment from an application. Runs
 * inside the caller's transaction.
 */
export const createStudentRecord = async (
  tx: DbClient,
  actor: ServiceActor,
  data: ReturnType<typeof studentSchema.parse> & { applicationId?: string },
): Promise<{ id: string; admissionNumber: string; temporaryPassword: string }> => {
  if (data.classId) await assertClassHasRoom(tx, data.classId);

  const year = new Date().getUTCFullYear();
  const admissionNumber = await nextAdmissionNumber(tx, year);
  const temporaryPassword = generateTemporaryPassword();

  const student = await tx.student.create({
    data: {
      admissionNumber,
      firstName: data.firstName,
      middleName: data.middleName ?? null,
      lastName: data.lastName,
      gender: data.gender,
      dateOfBirth: isoDateToDate(data.dateOfBirth),
      classId: data.classId,
      status: data.status,
      house: data.house ?? null,
      guardianName: data.guardianName,
      guardianPhone: data.guardianPhone,
      guardianEmail: data.guardianEmail ?? null,
      address: data.address ?? null,
      ...recordFields(data),
      leftOn: data.leftOn ? isoDateToDate(data.leftOn) : null,
      passwordHash: await hashPassword(temporaryPassword),
      mustChangePassword: true,
      applicationId: data.applicationId ?? null,
    },
  });

  await recordAudit(
    {
      actor: auditActorFor(actor),
      action: data.applicationId ? 'ENROLLED' : 'CREATE',
      entityType: 'Student',
      entityId: student.id,
      entityLabel: `${admissionNumber} ${student.firstName} ${student.lastName}`,
      after: snapshot(student),
      ...auditContextFor(actor),
    },
    tx,
  );
  // An enrolled applicant keeps the passport photograph sent with the application.
  if (data.applicationId) await photoFromApplication(tx, student.id, data.applicationId);
  await syncStudentHistory(tx, student.id);

  return { id: student.id, admissionNumber, temporaryPassword };
};

export const createStudent = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'student.create');
  const data = parseWith(studentSchema, input);
  return db.$transaction((tx) => createStudentRecord(tx, actor, data));
};

export const updateStudent = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'student.update');
  const data = parseWith(studentSchema, input);

  return db.$transaction(async (tx) => {
    const existing = await tx.student.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundError('Student');
    if (data.classId && data.classId !== existing.classId)
      await assertClassHasRoom(tx, data.classId, id);

    const updated = await tx.student.update({
      where: { id },
      data: {
        firstName: data.firstName,
        middleName: data.middleName ?? null,
        lastName: data.lastName,
        gender: data.gender,
        dateOfBirth: isoDateToDate(data.dateOfBirth),
        classId: data.classId,
        status: data.status,
        house: data.house ?? null,
        guardianName: data.guardianName,
        guardianPhone: data.guardianPhone,
        guardianEmail: data.guardianEmail ?? null,
        address: data.address ?? null,
        ...recordFields(data),
        // Leaving the school stamps the date unless one was entered.
        leftOn: data.leftOn
          ? isoDateToDate(data.leftOn)
          : LEFT_STATUSES.includes(data.status) && !LEFT_STATUSES.includes(existing.status)
            ? new Date(new Date().toISOString().slice(0, 10))
            : LEFT_STATUSES.includes(data.status)
              ? existing.leftOn
              : null,
      },
    });
    if (updated.classId !== existing.classId || updated.status !== existing.status) {
      await syncStudentHistory(tx, id);
    }

    const diff = diffSnapshots(snapshot(existing), snapshot(updated));
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'Student',
        entityId: id,
        entityLabel: `${updated.admissionNumber} ${updated.firstName} ${updated.lastName}`,
        before: diff.before,
        after: diff.after,
        ...auditContextFor(actor),
      },
      tx,
    );

    // A student who is no longer active must not keep a portal session.
    if (updated.status !== 'ACTIVE' && existing.status === 'ACTIVE') {
      await tx.session.updateMany({
        where: { studentId: id, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: `Status changed to ${updated.status}` },
      });
    }
    return updated;
  });
};

export const archiveStudent = async (actor: ServiceActor, id: string): Promise<void> => {
  assertCan(actor, 'student.delete');
  await db.$transaction(async (tx) => {
    const existing = await tx.student.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundError('Student');
    await tx.student.update({ where: { id }, data: { deletedAt: new Date() } });
    await tx.session.updateMany({
      where: { studentId: id, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'Archived' },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'Student',
        entityId: id,
        entityLabel: `${existing.admissionNumber} ${existing.firstName} ${existing.lastName}`,
        before: snapshot(existing),
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

/** Issues a new temporary password. It is returned once and never stored in clear. */
export const resetStudentPassword = async (
  actor: ServiceActor,
  id: string,
): Promise<{ temporaryPassword: string }> => {
  assertCan(actor, 'student.reset_password');
  const student = await db.student.findFirst({ where: { id, deletedAt: null } });
  if (!student) throw new NotFoundError('Student');
  if (student.status !== 'ACTIVE') {
    throw new PreconditionFailedError(
      'Only active students can sign in to the portal. Change the status to Active first.',
    );
  }

  const temporaryPassword = generateTemporaryPassword();
  await db.$transaction(async (tx) => {
    await tx.student.update({
      where: { id },
      data: {
        passwordHash: await hashPassword(temporaryPassword),
        mustChangePassword: true,
        failedLoginCount: 0,
        lockedUntil: null,
      },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'PASSWORD_FORCE_RESET',
        entityType: 'Student',
        entityId: id,
        entityLabel: `${student.admissionNumber} ${student.firstName} ${student.lastName}`,
        ...auditContextFor(actor),
      },
      tx,
    );
  });
  await revokeAllSessions({ scope: 'STUDENT', studentId: id }, 'Password reset by staff');
  await clearLockout(SessionScope.STUDENT, student.admissionNumber);
  return { temporaryPassword };
};

export const exportStudents = async (actor: ServiceActor) => {
  assertCan(actor, 'student.export');
  const rows = await db.student.findMany({
    where: { deletedAt: null },
    orderBy: [{ class: { name: 'asc' } }, { lastName: 'asc' }],
    select: {
      admissionNumber: true,
      lastName: true,
      firstName: true,
      middleName: true,
      gender: true,
      dateOfBirth: true,
      status: true,
      house: true,
      guardianName: true,
      guardianPhone: true,
      guardianEmail: true,
      class: { select: { name: true } },
    },
  });
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'EXPORTED',
    entityType: 'Student',
    entityLabel: `${rows.length} students`,
    ...auditContextFor(actor),
  });
  await alertSecurityEvent(actor, {
    title: 'student register exported',
    detail: `The student register (${rows.length} records, including guardian contact details) was downloaded as CSV.`,
  });
  return rows;
};
