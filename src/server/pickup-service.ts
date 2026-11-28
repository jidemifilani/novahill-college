import 'server-only';

import { createHash } from 'node:crypto';

import { NotFoundError, PreconditionFailedError, ValidationError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit, type AuditActor } from '@/lib/audit';
import type { CurrentGuardian } from '@/lib/auth/current-user';
import { db, type DbClient } from '@/lib/db';
import { isoDateToDate } from '@/lib/dates';
import { assertCan } from '@/lib/rbac/guard';
import { pickupContactSchema } from '@/lib/validation/operations';

import { assertParentOf } from './parent-service';
import { checkUpload } from './storage-service';
import { encodePassport, studentPhotoUrl } from './student-photo-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Authorised pickup adults (recommendation 55). Parents list who may collect
 * their child, with a photo if they like; gate staff look a student up and
 * see the list. Every look-up is in the audit log.
 */

export const MAX_PICKUP_CONTACTS = 6;

const lagosToday = () =>
  isoDateToDate(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date()));

/** Contacts that count today: not removed, not past their end date. */
const currentWhere = (studentId: string) => ({
  studentId,
  revokedAt: null,
  OR: [{ validUntil: null }, { validUntil: { gte: lagosToday() } }],
});

const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === 'string' ? value : undefined;
};

const pickupPhotoUrl = (contactFileId: string | null) =>
  contactFileId ? `/api/admin/files/${contactFileId}` : null;

const addContact = async (
  studentId: string,
  form: FormData,
  by: {
    actor: AuditActor;
    guardianId?: string;
    userId?: string;
    context?: ReturnType<typeof auditContextFor>;
  },
) => {
  const data = parseWith(pickupContactSchema, {
    fullName: field(form, 'fullName'),
    relationship: field(form, 'relationship'),
    phone: field(form, 'phone'),
    idNote: field(form, 'idNote') ?? '',
    validUntil: field(form, 'validUntil') ?? '',
  });
  const photoEntry = form.get('photo');
  const photo =
    photoEntry && typeof photoEntry !== 'string' && photoEntry.size > 0
      ? await encodePassport(
          (
            await checkUpload(photoEntry, {
              allowed: ['jpeg', 'png', 'webp'],
              maxBytes: 8 * 1024 * 1024,
              field: 'photo',
            })
          ).bytes,
        )
      : null;
  if (data.validUntil && isoDateToDate(data.validUntil) < lagosToday()) {
    throw new ValidationError([
      {
        path: 'validUntil',
        message: 'That date has passed. Leave it blank or choose a later date.',
      },
    ]);
  }

  return db.$transaction(async (tx: DbClient) => {
    const count = await tx.pickupContact.count({ where: currentWhere(studentId) });
    if (count >= MAX_PICKUP_CONTACTS) {
      throw new PreconditionFailedError(
        `A student can have ${MAX_PICKUP_CONTACTS} people on the list. Remove one first.`,
      );
    }
    const contact = await tx.pickupContact.create({
      data: {
        studentId,
        fullName: data.fullName,
        relationship: data.relationship,
        phone: data.phone,
        idNote: data.idNote ?? null,
        validUntil: data.validUntil ? isoDateToDate(data.validUntil) : null,
        addedByGuardianId: by.guardianId ?? null,
        addedByUserId: by.userId ?? null,
      },
    });
    if (photo) {
      const file = await tx.storedFile.create({
        data: {
          ownerType: 'PickupContact',
          ownerId: contact.id,
          purpose: 'pickup_photo',
          fileName: 'pickup.webp',
          contentType: 'image/webp',
          sizeBytes: photo.length,
          sha256: createHash('sha256').update(photo).digest('hex'),
          data: photo,
          isPublic: false,
          width: 600,
          height: 800,
        },
        select: { id: true },
      });
      await tx.pickupContact.update({ where: { id: contact.id }, data: { photoFileId: file.id } });
    }
    await recordAudit(
      {
        actor: by.actor,
        action: 'CREATE',
        entityType: 'PickupContact',
        entityId: contact.id,
        entityLabel: `${data.fullName} (${data.relationship})`,
        after: { studentId, validUntil: data.validUntil ?? null, photo: Boolean(photo) },
        ...(by.context ?? {}),
      },
      tx,
    );
    return contact;
  });
};

const revokeContact = async (
  contactId: string,
  allowed: (studentId: string) => void,
  actor: AuditActor,
  context?: ReturnType<typeof auditContextFor>,
) => {
  await db.$transaction(async (tx) => {
    const contact = await tx.pickupContact.findUnique({ where: { id: contactId } });
    if (!contact || contact.revokedAt) throw new NotFoundError('Pickup contact');
    allowed(contact.studentId);
    await tx.pickupContact.update({ where: { id: contactId }, data: { revokedAt: new Date() } });
    if (contact.photoFileId) await tx.storedFile.deleteMany({ where: { id: contact.photoFileId } });
    await recordAudit(
      {
        actor,
        action: 'DELETE',
        entityType: 'PickupContact',
        entityId: contactId,
        entityLabel: `${contact.fullName} (${contact.relationship})`,
        ...(context ?? {}),
      },
      tx,
    );
  });
};

const parentActor = (guardian: CurrentGuardian): AuditActor => ({
  userId: null,
  label: guardian.email,
  type: 'PARENT',
});

// ── Parents ─────────────────────────────────────────────────────────────────

export const listPickupForParent = async (guardian: CurrentGuardian, studentId: string) => {
  assertParentOf(guardian, studentId);
  return db.pickupContact.findMany({
    where: currentWhere(studentId),
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      fullName: true,
      relationship: true,
      phone: true,
      idNote: true,
      validUntil: true,
      photoFileId: true,
    },
  });
};

export const addPickupByParent = async (
  guardian: CurrentGuardian,
  studentId: string,
  form: FormData,
) => {
  assertParentOf(guardian, studentId);
  return addContact(studentId, form, { actor: parentActor(guardian), guardianId: guardian.id });
};

export const revokePickupByParent = (guardian: CurrentGuardian, contactId: string) =>
  revokeContact(
    contactId,
    (studentId) => assertParentOf(guardian, studentId),
    parentActor(guardian),
  );

// ── Staff ───────────────────────────────────────────────────────────────────

/** Students matching a name or admission number, for the gate. */
export const searchStudentsForPickup = async (actor: ServiceActor, q: string) => {
  assertCan(actor, 'pickup.check');
  const term = q.trim();
  if (term.length < 2) return [];
  const rows = await db.student.findMany({
    where: {
      deletedAt: null,
      status: 'ACTIVE',
      OR: [
        { firstName: { contains: term, mode: 'insensitive' } },
        { lastName: { contains: term, mode: 'insensitive' } },
        { admissionNumber: { contains: term.toUpperCase() } },
      ],
    },
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    take: 12,
    select: {
      id: true,
      admissionNumber: true,
      firstName: true,
      lastName: true,
      photoFileId: true,
      class: { select: { name: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    name: `${row.firstName} ${row.lastName}`,
    admissionNumber: row.admissionNumber,
    className: row.class?.name ?? null,
    photoUrl: studentPhotoUrl(row.id, row.photoFileId),
  }));
};

/** Everyone who may collect this student today. The look-up is logged. */
export const pickupListForStaff = async (actor: ServiceActor, studentId: string) => {
  assertCan(actor, 'pickup.check');
  const student = await db.student.findFirst({
    where: { id: studentId, deletedAt: null },
    select: {
      id: true,
      admissionNumber: true,
      firstName: true,
      lastName: true,
      photoFileId: true,
      guardianName: true,
      guardianPhone: true,
      class: { select: { name: true } },
      busStop: { select: { name: true, route: { select: { code: true } } } },
      guardians: {
        where: { guardian: { status: { not: 'SUSPENDED' } } },
        select: {
          relationship: true,
          guardian: { select: { firstName: true, lastName: true, phone: true } },
        },
      },
    },
  });
  if (!student) throw new NotFoundError('Student');
  const contacts = await db.pickupContact.findMany({
    where: currentWhere(studentId),
    orderBy: { createdAt: 'asc' },
  });
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'VIEWED',
    entityType: 'PickupList',
    entityId: studentId,
    entityLabel: `${student.admissionNumber} ${student.firstName} ${student.lastName}`,
    ...auditContextFor(actor),
  });
  return {
    student: {
      id: student.id,
      name: `${student.firstName} ${student.lastName}`,
      admissionNumber: student.admissionNumber,
      className: student.class?.name ?? null,
      photoUrl: studentPhotoUrl(student.id, student.photoFileId),
      bus: student.busStop ? `${student.busStop.route.code}: ${student.busStop.name}` : null,
    },
    parents: [
      {
        name: student.guardianName,
        relationship: 'Parent or guardian (record)',
        phone: student.guardianPhone,
      },
      ...student.guardians.map((link) => ({
        name: `${link.guardian.firstName} ${link.guardian.lastName}`,
        relationship: link.relationship,
        phone: link.guardian.phone,
      })),
    ],
    contacts: contacts.map((contact) => ({
      id: contact.id,
      fullName: contact.fullName,
      relationship: contact.relationship,
      phone: contact.phone,
      idNote: contact.idNote,
      validUntil: contact.validUntil,
      photoUrl: pickupPhotoUrl(contact.photoFileId),
      addedBy: contact.addedByGuardianId ? 'parent' : 'school',
    })),
  };
};

export const addPickupByStaff = async (actor: ServiceActor, studentId: string, form: FormData) => {
  assertCan(actor, 'pickup.manage');
  const student = await db.student.findFirst({
    where: { id: studentId, deletedAt: null },
    select: { id: true },
  });
  if (!student) throw new NotFoundError('Student');
  return addContact(studentId, form, {
    actor: auditActorFor(actor),
    userId: auditActorFor(actor).userId ?? undefined,
    context: auditContextFor(actor),
  });
};

export const revokePickupByStaff = (actor: ServiceActor, contactId: string) => {
  assertCan(actor, 'pickup.manage');
  return revokeContact(contactId, () => undefined, auditActorFor(actor), auditContextFor(actor));
};
