import 'server-only';
import { parseWith } from '@/lib/api/validate';

import { NotFoundError } from '@/lib/api/errors';
import { diffSnapshots, recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { lagosLocalToDate } from '@/lib/dates';
import { assertCan } from '@/lib/rbac/guard';
import { announcementSchema } from '@/lib/validation/admin';

import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/** Student portal notices. A null class addresses every student. */

const liveWhere = () => {
  const now = new Date();
  return {
    deletedAt: null,
    publishedAt: { lte: now },
    OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
  };
};

/** What one student can see: school-wide notices plus their own class. */
export const listAnnouncementsForStudent = async (classId: string | null, take = 20) =>
  db.announcement.findMany({
    where: {
      ...liveWhere(),
      AND: [{ OR: [{ classId: null }, ...(classId ? [{ classId }] : [])] }],
    },
    orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }],
    take,
    select: {
      id: true,
      title: true,
      body: true,
      pinned: true,
      publishedAt: true,
      class: { select: { name: true } },
      author: { select: { firstName: true, lastName: true, jobTitle: true } },
    },
  });

export const listAnnouncements = async (actor: ServiceActor) => {
  assertCan(actor, 'announcement.read');
  return db.announcement.findMany({
    where: { deletedAt: null },
    orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }],
    select: {
      id: true,
      title: true,
      body: true,
      pinned: true,
      publishedAt: true,
      expiresAt: true,
      classId: true,
      class: { select: { name: true } },
      author: { select: { firstName: true, lastName: true } },
    },
  });
};

const snapshot = (row: {
  title: string;
  body: string;
  classId: string | null;
  pinned: boolean;
  expiresAt: Date | null;
}) => ({
  title: row.title,
  bodyLength: row.body.length,
  classId: row.classId,
  pinned: row.pinned,
  expiresAt: row.expiresAt?.toISOString() ?? null,
});

export const createAnnouncement = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'announcement.create');
  const data = parseWith(announcementSchema, input);
  return db.$transaction(async (tx) => {
    const row = await tx.announcement.create({
      data: {
        title: data.title,
        body: data.body,
        classId: data.classId,
        pinned: data.pinned,
        expiresAt: data.expiresAt ? lagosLocalToDate(data.expiresAt) : null,
        authorId: actor.id,
      },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'CREATE',
        entityType: 'Announcement',
        entityId: row.id,
        entityLabel: row.title,
        after: snapshot(row),
        ...auditContextFor(actor),
      },
      tx,
    );
    return row;
  });
};

export const updateAnnouncement = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'announcement.update');
  const data = parseWith(announcementSchema, input);
  return db.$transaction(async (tx) => {
    const existing = await tx.announcement.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundError('Announcement');
    const updated = await tx.announcement.update({
      where: { id },
      data: {
        title: data.title,
        body: data.body,
        classId: data.classId,
        pinned: data.pinned,
        expiresAt: data.expiresAt ? lagosLocalToDate(data.expiresAt) : null,
      },
    });
    const diff = diffSnapshots(snapshot(existing), snapshot(updated));
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'Announcement',
        entityId: id,
        entityLabel: updated.title,
        before: diff.before,
        after: diff.after,
        ...auditContextFor(actor),
      },
      tx,
    );
    return updated;
  });
};

export const deleteAnnouncement = async (actor: ServiceActor, id: string): Promise<void> => {
  assertCan(actor, 'announcement.delete');
  await db.$transaction(async (tx) => {
    const existing = await tx.announcement.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundError('Announcement');
    await tx.announcement.update({ where: { id }, data: { deletedAt: new Date() } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'Announcement',
        entityId: id,
        entityLabel: existing.title,
        before: snapshot(existing),
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};
