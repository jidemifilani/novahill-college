import 'server-only';

import { ConflictError, NotFoundError, PreconditionFailedError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import type { CurrentStudent } from '@/lib/auth/current-user';
import { db } from '@/lib/db';
import { assertCan } from '@/lib/rbac/guard';
import { clubSchema } from '@/lib/validation/operations';
import type { ClassLevel } from '@/generated/prisma/enums';

import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Clubs and societies (recommendation 57): students join from the portal,
 * staff see live member lists instead of paper sign-up sheets.
 */

/** Students may belong to this many clubs at once. */
export const MAX_CLUBS_PER_STUDENT = 3;

const studentActor = (student: CurrentStudent) => ({
  userId: null,
  label: student.admissionNumber,
  type: 'STUDENT' as const,
});

const levelOf = async (student: CurrentStudent): Promise<ClassLevel | null> => {
  if (!student.classId) return null;
  const schoolClass = await db.schoolClass.findUnique({
    where: { id: student.classId },
    select: { level: true },
  });
  return schoolClass?.level ?? null;
};

const eligible = (levels: ClassLevel[], level: ClassLevel | null) =>
  levels.length === 0 || (level !== null && levels.includes(level));

/** The clubs a student may see in the portal, with their own memberships. */
export const clubsForStudent = async (student: CurrentStudent) => {
  const [level, clubs, mine] = await Promise.all([
    levelOf(student),
    db.club.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { memberships: true } } },
    }),
    db.clubMembership.findMany({ where: { studentId: student.id }, select: { clubId: true } }),
  ]);
  const joined = new Set(mine.map((row) => row.clubId));
  return {
    joinedCount: joined.size,
    max: MAX_CLUBS_PER_STUDENT,
    clubs: clubs
      .filter((club) => joined.has(club.id) || eligible(club.levels, level))
      .map((club) => ({
        id: club.id,
        name: club.name,
        description: club.description,
        meetingDay: club.meetingDay,
        meetingTime: club.meetingTime,
        venue: club.venue,
        patronName: club.patronName,
        members: club._count.memberships,
        capacity: club.capacity,
        isOpen: club.isOpen,
        joined: joined.has(club.id),
        full: club.capacity !== null && club._count.memberships >= club.capacity,
      })),
  };
};

export const joinClub = async (student: CurrentStudent, clubId: string) => {
  const level = await levelOf(student);
  await db.$transaction(async (tx) => {
    const club = await tx.club.findFirst({
      where: { id: clubId, isActive: true },
      include: { _count: { select: { memberships: true } } },
    });
    if (!club) throw new NotFoundError('Club');
    if (!club.isOpen)
      throw new PreconditionFailedError(`${club.name} is not taking new members right now.`);
    if (!eligible(club.levels, level)) {
      throw new PreconditionFailedError(`${club.name} is not open to your class.`);
    }
    const already = await tx.clubMembership.findUnique({
      where: { clubId_studentId: { clubId, studentId: student.id } },
    });
    if (already) return;
    const count = await tx.clubMembership.count({ where: { studentId: student.id } });
    if (count >= MAX_CLUBS_PER_STUDENT) {
      throw new PreconditionFailedError(
        `You can be in ${MAX_CLUBS_PER_STUDENT} clubs at once. Leave one to join ${club.name}.`,
      );
    }
    if (club.capacity !== null && club._count.memberships >= club.capacity) {
      throw new ConflictError(`${club.name} is full. Ask the patron to add you to a waiting list.`);
    }
    await tx.clubMembership.create({ data: { clubId, studentId: student.id } });
    await recordAudit(
      {
        actor: studentActor(student),
        action: 'JOINED',
        entityType: 'Club',
        entityId: clubId,
        entityLabel: club.name,
      },
      tx,
    );
  });
};

export const leaveClub = async (student: CurrentStudent, clubId: string) => {
  await db.$transaction(async (tx) => {
    const membership = await tx.clubMembership.findUnique({
      where: { clubId_studentId: { clubId, studentId: student.id } },
      include: { club: { select: { name: true } } },
    });
    if (!membership) return;
    await tx.clubMembership.delete({ where: { id: membership.id } });
    await recordAudit(
      {
        actor: studentActor(student),
        action: 'LEFT',
        entityType: 'Club',
        entityId: clubId,
        entityLabel: membership.club.name,
      },
      tx,
    );
  });
};

// ── Staff ───────────────────────────────────────────────────────────────────

export const listClubsForStaff = async (actor: ServiceActor) => {
  assertCan(actor, 'club.manage');
  return db.club.findMany({
    orderBy: [{ isActive: 'desc' }, { sortOrder: 'asc' }, { name: 'asc' }],
    include: { _count: { select: { memberships: true } } },
  });
};

export const getClubForStaff = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'club.manage');
  const club = await db.club.findUnique({
    where: { id },
    include: {
      memberships: {
        orderBy: [{ student: { lastName: 'asc' } }, { student: { firstName: 'asc' } }],
        select: {
          joinedAt: true,
          student: {
            select: {
              id: true,
              admissionNumber: true,
              firstName: true,
              lastName: true,
              class: { select: { name: true } },
            },
          },
        },
      },
    },
  });
  if (!club) throw new NotFoundError('Club');
  return club;
};

export const saveClub = async (actor: ServiceActor, id: string | null, input: unknown) => {
  assertCan(actor, 'club.manage');
  const data = parseWith(clubSchema, input);
  const clash = await db.club.findFirst({
    where: { name: { equals: data.name, mode: 'insensitive' }, ...(id ? { id: { not: id } } : {}) },
    select: { id: true },
  });
  if (clash) {
    throw new ConflictError('There is already a club with that name.', [
      { path: 'name', message: 'Choose a different name.' },
    ]);
  }
  const values = {
    name: data.name,
    description: data.description,
    meetingDay: data.meetingDay,
    meetingTime: data.meetingTime,
    venue: data.venue ?? null,
    patronName: data.patronName ?? null,
    levels: data.levels,
    capacity: data.capacity,
    isOpen: data.isOpen,
    isActive: data.isActive,
  };
  return db.$transaction(async (tx) => {
    const before = id ? await tx.club.findUnique({ where: { id } }) : null;
    if (id && !before) throw new NotFoundError('Club');
    const club = id
      ? await tx.club.update({ where: { id }, data: values })
      : await tx.club.create({ data: values });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: id ? 'UPDATE' : 'CREATE',
        entityType: 'Club',
        entityId: club.id,
        entityLabel: club.name,
        before: before
          ? { isOpen: before.isOpen, isActive: before.isActive, capacity: before.capacity }
          : undefined,
        after: { isOpen: club.isOpen, isActive: club.isActive, capacity: club.capacity },
        ...auditContextFor(actor),
      },
      tx,
    );
    return club;
  });
};

export const removeClubMember = async (actor: ServiceActor, clubId: string, studentId: string) => {
  assertCan(actor, 'club.manage');
  await db.$transaction(async (tx) => {
    const membership = await tx.clubMembership.findUnique({
      where: { clubId_studentId: { clubId, studentId } },
      include: {
        club: { select: { name: true } },
        student: { select: { admissionNumber: true } },
      },
    });
    if (!membership) throw new NotFoundError('Membership');
    await tx.clubMembership.delete({ where: { id: membership.id } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'LEFT',
        entityType: 'Club',
        entityId: clubId,
        entityLabel: `${membership.club.name}: ${membership.student.admissionNumber} removed`,
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

export const deleteClub = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'club.manage');
  await db.$transaction(async (tx) => {
    const club = await tx.club.findUnique({
      where: { id },
      include: { _count: { select: { memberships: true } } },
    });
    if (!club) throw new NotFoundError('Club');
    await tx.club.delete({ where: { id } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'Club',
        entityId: id,
        entityLabel: club.name,
        before: { members: club._count.memberships },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};
