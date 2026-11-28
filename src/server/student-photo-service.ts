import 'server-only';

import { createHash } from 'node:crypto';

import sharp from 'sharp';

import { NotFoundError } from '@/lib/api/errors';
import { recordAudit } from '@/lib/audit';
import { db, type DbClient } from '@/lib/db';
import { logger } from '@/lib/logger';
import { assertCan } from '@/lib/rbac/guard';

import { checkUpload } from './storage-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Student passport photographs. Private: they are served only to signed-in
 * staff who can read student records, never from the public /files route.
 * Every photo is cropped to passport shape (3:4), turned the right way up
 * and saved as WebP with all metadata (GPS, camera) removed.
 */

export const PHOTO_PURPOSE = 'student_photo';
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

export const encodePassport = async (input: Uint8Array) => {
  const data = await sharp(input, { failOn: 'error' })
    .rotate()
    .resize({ width: 600, height: 800, fit: 'cover', position: 'attention' })
    .webp({ quality: 84 })
    .toBuffer();
  return new Uint8Array(data) as Uint8Array<ArrayBuffer>;
};

const savePhoto = async (
  tx: DbClient,
  studentId: string,
  bytes: Uint8Array<ArrayBuffer>,
  uploadedById: string | null,
) => {
  const student = await tx.student.findUnique({
    where: { id: studentId },
    select: { photoFileId: true, admissionNumber: true },
  });
  if (!student) throw new NotFoundError('Student');
  const file = await tx.storedFile.create({
    data: {
      ownerType: 'Student',
      ownerId: studentId,
      purpose: PHOTO_PURPOSE,
      fileName: `${student.admissionNumber.replaceAll('/', '-')}.webp`,
      contentType: 'image/webp',
      sizeBytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      data: bytes,
      isPublic: false,
      width: 600,
      height: 800,
      uploadedById,
    },
    select: { id: true },
  });
  await tx.student.update({ where: { id: studentId }, data: { photoFileId: file.id } });
  if (student.photoFileId) await tx.storedFile.deleteMany({ where: { id: student.photoFileId } });
  return file.id;
};

export const uploadStudentPhoto = async (
  actor: ServiceActor,
  studentId: string,
  form: FormData,
) => {
  assertCan(actor, 'student.update');
  const upload = await checkUpload(form.get('file'), {
    allowed: ['jpeg', 'png', 'webp'],
    maxBytes: MAX_PHOTO_BYTES,
  });
  const bytes = await encodePassport(upload.bytes);
  return db.$transaction(async (tx) => {
    const student = await tx.student.findFirst({
      where: { id: studentId, deletedAt: null },
      select: { admissionNumber: true, firstName: true, lastName: true },
    });
    if (!student) throw new NotFoundError('Student');
    const fileId = await savePhoto(tx, studentId, bytes, auditActorFor(actor).userId);
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPLOADED',
        entityType: 'StudentPhoto',
        entityId: studentId,
        entityLabel: `${student.admissionNumber} ${student.firstName} ${student.lastName}`,
        after: { sizeBytes: bytes.length },
        ...auditContextFor(actor),
      },
      tx,
    );
    return { fileId };
  });
};

export const removeStudentPhoto = async (actor: ServiceActor, studentId: string) => {
  assertCan(actor, 'student.update');
  await db.$transaction(async (tx) => {
    const student = await tx.student.findFirst({
      where: { id: studentId, deletedAt: null },
      select: { photoFileId: true, admissionNumber: true, firstName: true, lastName: true },
    });
    if (!student) throw new NotFoundError('Student');
    if (!student.photoFileId) return;
    await tx.student.update({ where: { id: studentId }, data: { photoFileId: null } });
    await tx.storedFile.deleteMany({ where: { id: student.photoFileId } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'StudentPhoto',
        entityId: studentId,
        entityLabel: `${student.admissionNumber} ${student.firstName} ${student.lastName}`,
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

/** The photo bytes for a staff page; archived students' photos stay readable. */
export const getStudentPhoto = async (actor: ServiceActor, studentId: string) => {
  assertCan(actor, 'student.read');
  const student = await db.student.findUnique({
    where: { id: studentId },
    select: { photoFileId: true },
  });
  if (!student?.photoFileId) throw new NotFoundError('Photo');
  const file = await db.storedFile.findUnique({
    where: { id: student.photoFileId },
    select: { data: true, contentType: true, sizeBytes: true, sha256: true },
  });
  if (!file) throw new NotFoundError('Photo');
  return file;
};

/**
 * At enrolment, the passport photograph from the application becomes the
 * student's photo. A photo that cannot be read is skipped, never fatal.
 */
export const photoFromApplication = async (
  tx: DbClient,
  studentId: string,
  applicationId: string,
) => {
  const passport = await tx.storedFile.findFirst({
    where: { ownerType: 'Application', ownerId: applicationId, purpose: 'passport_photo' },
    orderBy: { createdAt: 'desc' },
    select: { data: true },
  });
  if (!passport) return;
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = await encodePassport(passport.data);
  } catch (error) {
    logger.warn('Application passport photo could not be read', { applicationId, error });
    return;
  }
  await savePhoto(tx, studentId, bytes, null);
};

/** The URL staff pages use for a photo; the file id busts the browser cache on change. */
export const studentPhotoUrl = (studentId: string, photoFileId: string | null) =>
  photoFileId ? `/api/admin/students/${studentId}/photo?v=${photoFileId.slice(0, 8)}` : null;
