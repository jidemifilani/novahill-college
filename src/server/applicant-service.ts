import 'server-only';

import { z } from 'zod';

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
  ValidationError,
} from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { lagosLocalToDate } from '@/lib/dates';
import { serverEnv } from '@/lib/env';
import { APPLICATION_STATUS_LABEL, CLASS_LEVEL_LABEL } from '@/lib/labels';
import { enforceRateLimit } from '@/lib/rate-limit';
import { assertCan } from '@/lib/rbac/guard';
import { formatDateTime } from '@/lib/utils';
import { assessmentSlotSchema } from '@/lib/validation/admin';
import type { ClassLevel } from '@/generated/prisma/enums';

import { notify } from './notifications';
import { acceptanceFeeKobo, applicationFeeKobo, getOperations } from './operations-service';
import { getSchoolProfile } from './settings-service';
import { checkUpload } from './storage-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * The applicant's own page (recommendations 22, 28, 29 and 30): fee,
 * assessment booking, documents and the offer. Access comes from the signed
 * applicant cookie, granted after the reference-and-email check.
 */

export const DOCUMENT_PURPOSES = {
  birth_certificate: 'Birth certificate',
  last_report: 'Latest school report',
  passport_photo: 'Passport photograph',
  other: 'Other document',
} as const;

type DocumentPurpose = keyof typeof DOCUMENT_PURPOSES;

const OPEN_STATUSES = ['SUBMITTED', 'UNDER_REVIEW', 'EXAM_SCHEDULED'] as const;
const BOOKABLE = new Set<string>(OPEN_STATUSES);
const MAX_DOCUMENTS = 8;
const REBOOK_CUTOFF_MS = 24 * 60 * 60 * 1000;

const publicActor = (email: string) => ({ userId: null, label: email, type: 'PUBLIC' as const });

const slotTaken = (slotId: string) =>
  db.application.count({
    where: { slotId, deletedAt: null, status: { notIn: ['DECLINED', 'WITHDRAWN'] } },
  });

/** Everything the applicant page shows, in one call. */
export const getApplicantOverview = async (applicationId: string) => {
  const [application, ops] = await Promise.all([
    db.application.findFirst({
      where: { id: applicationId, deletedAt: null, anonymisedAt: null },
      include: {
        slot: true,
        events: { orderBy: { createdAt: 'asc' }, select: { toStatus: true, createdAt: true } },
        payments: {
          where: { status: 'SUCCESS' },
          select: {
            purpose: true,
            receiptNumber: true,
            amountKobo: true,
            paidAt: true,
            reference: true,
          },
        },
      },
    }),
    getOperations(),
  ]);
  if (!application) return null;

  const documents = await db.storedFile.findMany({
    where: { ownerType: 'Application', ownerId: application.id },
    orderBy: { createdAt: 'asc' },
    select: { id: true, purpose: true, fileName: true, sizeBytes: true, createdAt: true },
  });

  const feeKobo = applicationFeeKobo(ops);
  const feeDue = feeKobo > 0 && !application.applicationFeePaidAt;
  const canBook =
    BOOKABLE.has(application.status) &&
    !feeDue &&
    (!application.slot || application.slot.startsAt.getTime() - Date.now() > REBOOK_CUTOFF_MS);

  const slots = canBook
    ? await db.assessmentSlot.findMany({
        where: {
          isOpen: true,
          startsAt: { gt: new Date(Date.now() + REBOOK_CUTOFF_MS) },
          OR: [
            { entryLevels: { isEmpty: true } },
            { entryLevels: { has: application.entryLevel } },
          ],
        },
        orderBy: { startsAt: 'asc' },
        take: 12,
      })
    : [];
  const slotsWithSpace = (
    await Promise.all(
      slots.map(async (slot) => ({
        ...slot,
        remaining: slot.capacity - (await slotTaken(slot.id)),
      })),
    )
  ).filter((slot) => slot.remaining > 0 || slot.id === application.slotId);

  return {
    application,
    statusLabel: APPLICATION_STATUS_LABEL[application.status],
    entryLevelLabel: CLASS_LEVEL_LABEL[application.entryLevel],
    fee: { kobo: feeKobo, due: feeDue, paidAt: application.applicationFeePaidAt },
    acceptance: {
      kobo: acceptanceFeeKobo(ops),
      acceptedAt: application.offerAcceptedAt,
      open: application.status === 'OFFERED' && !application.offerAcceptedAt,
    },
    canBook,
    slots: slotsWithSpace,
    documents,
    canUpload: BOOKABLE.has(application.status) || application.status === 'OFFERED',
    receipts: application.payments,
  };
};

// ── Booking ─────────────────────────────────────────────────────────────────

const bookSchema = z.object({ slotId: z.uuid('Choose a session.') });

export const bookAssessment = async (applicationId: string, input: unknown) => {
  const { slotId } = parseWith(bookSchema, input);
  await enforceRateLimit('public-form', `book:${applicationId}`);
  const ops = await getOperations();

  const booked = await db.$transaction(async (tx) => {
    // Lock the session row so two parents cannot take its last place at once.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM assessment_slots WHERE id = ${slotId}::uuid FOR UPDATE
    `;
    if (locked.length === 0) throw new NotFoundError('Assessment session');
    const [slot, application] = await Promise.all([
      tx.assessmentSlot.findUniqueOrThrow({ where: { id: slotId } }),
      tx.application.findFirst({
        where: { id: applicationId, deletedAt: null },
        include: { slot: true },
      }),
    ]);
    if (!application) throw new NotFoundError('Application');
    if (!BOOKABLE.has(application.status)) {
      throw new PreconditionFailedError('This application can no longer book an assessment.');
    }
    if (applicationFeeKobo(ops) > 0 && !application.applicationFeePaidAt) {
      throw new PreconditionFailedError('Please pay the application fee before booking.');
    }
    if (application.slotId === slotId) return { application, slot, changed: false };
    if (application.slot && application.slot.startsAt.getTime() - Date.now() <= REBOOK_CUTOFF_MS) {
      throw new PreconditionFailedError(
        'Your session is less than a day away, so it can no longer be changed online. Please call the school.',
      );
    }
    if (!slot.isOpen || slot.startsAt.getTime() - Date.now() <= REBOOK_CUTOFF_MS) {
      throw new PreconditionFailedError('That session is no longer taking bookings.');
    }
    if (slot.entryLevels.length > 0 && !slot.entryLevels.includes(application.entryLevel)) {
      throw new ValidationError([
        { path: 'slotId', message: 'That session is for other classes.' },
      ]);
    }
    const taken = await tx.application.count({
      where: { slotId, deletedAt: null, status: { notIn: ['DECLINED', 'WITHDRAWN'] } },
    });
    if (taken >= slot.capacity)
      throw new ConflictError('That session has just filled up. Please choose another.');

    await tx.application.update({
      where: { id: applicationId },
      data: { slotId, examDate: slot.startsAt, status: 'EXAM_SCHEDULED' },
    });
    await tx.applicationEvent.create({
      data: {
        applicationId,
        fromStatus: application.status,
        toStatus: 'EXAM_SCHEDULED',
        note: `Booked online: ${formatDateTime(slot.startsAt)}, ${slot.location}`,
      },
    });
    await recordAudit(
      {
        actor: publicActor(application.guardianEmail),
        action: 'BOOKED',
        entityType: 'Application',
        entityId: applicationId,
        entityLabel: application.reference,
        before: { slotId: application.slotId },
        after: { slotId, startsAt: slot.startsAt.toISOString() },
      },
      tx,
    );
    return { application, slot, changed: true };
  });

  if (booked.changed) {
    const app = booked.application;
    await notify(
      { name: app.guardianName, email: app.guardianEmail, phone: app.guardianPhone },
      'assessment_scheduled',
      {
        guardian: app.guardianName,
        applicant: `${app.firstName} ${app.lastName}`,
        when: `${formatDateTime(booked.slot.startsAt)}, ${booked.slot.location}`,
        url: `${serverEnv.APP_URL.replace(/\/$/, '')}/admissions/status?reference=${app.reference}`,
      },
      { subject: { type: 'Application', id: app.id } },
    );
  }
  return { startsAt: booked.slot.startsAt };
};

// ── Documents ───────────────────────────────────────────────────────────────

export const uploadApplicationDocument = async (applicationId: string, form: FormData) => {
  const purposeRaw = String(form.get('purpose') ?? '');
  if (!(purposeRaw in DOCUMENT_PURPOSES)) {
    throw new ValidationError([{ path: 'purpose', message: 'Choose what the document is.' }]);
  }
  const purpose = purposeRaw as DocumentPurpose;
  await enforceRateLimit('public-upload', applicationId);
  const file = await checkUpload(form.get('file'), {
    allowed:
      purpose === 'passport_photo' ? ['jpeg', 'png', 'webp'] : ['pdf', 'jpeg', 'png', 'webp'],
    maxBytes: 3 * 1024 * 1024,
  });

  return db.$transaction(async (tx) => {
    const application = await tx.application.findFirst({
      where: { id: applicationId, deletedAt: null, anonymisedAt: null },
    });
    if (!application) throw new NotFoundError('Application');
    if (!BOOKABLE.has(application.status) && application.status !== 'OFFERED') {
      throw new PreconditionFailedError('Documents can no longer be added to this application.');
    }
    // One file per kind of document, except "other": a new upload replaces the old one.
    if (purpose !== 'other') {
      await tx.storedFile.deleteMany({
        where: { ownerType: 'Application', ownerId: applicationId, purpose },
      });
    }
    const count = await tx.storedFile.count({
      where: { ownerType: 'Application', ownerId: applicationId },
    });
    if (count >= MAX_DOCUMENTS) {
      throw new PreconditionFailedError(
        `An application can hold ${MAX_DOCUMENTS} documents. Remove one first.`,
      );
    }
    const stored = await tx.storedFile.create({
      data: {
        ownerType: 'Application',
        ownerId: applicationId,
        purpose,
        fileName: file.fileName,
        contentType: file.contentType,
        sizeBytes: file.sizeBytes,
        sha256: file.sha256,
        data: file.bytes,
        isPublic: false,
        width: file.width,
        height: file.height,
      },
      select: { id: true, purpose: true, fileName: true },
    });
    await recordAudit(
      {
        actor: publicActor(application.guardianEmail),
        action: 'UPLOADED',
        entityType: 'Application',
        entityId: applicationId,
        entityLabel: application.reference,
        after: { purpose, file: file.fileName, bytes: file.sizeBytes },
      },
      tx,
    );
    return stored;
  });
};

export const deleteApplicationDocument = async (applicationId: string, fileId: string) => {
  const file = await db.storedFile.findFirst({
    where: { id: fileId, ownerType: 'Application', ownerId: applicationId },
    select: { id: true },
  });
  if (!file) throw new NotFoundError('Document');
  const application = await db.application.findUniqueOrThrow({ where: { id: applicationId } });
  if (!BOOKABLE.has(application.status) && application.status !== 'OFFERED') {
    throw new ForbiddenError('Documents can no longer be changed on this application.');
  }
  await db.storedFile.delete({ where: { id: fileId } });
};

export const listApplicationDocuments = async (actor: ServiceActor, applicationId: string) => {
  assertCan(actor, 'application.read');
  return db.storedFile.findMany({
    where: { ownerType: 'Application', ownerId: applicationId },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      purpose: true,
      fileName: true,
      sizeBytes: true,
      contentType: true,
      createdAt: true,
    },
  });
};

// ── Offer letter ────────────────────────────────────────────────────────────

export const getOfferLetter = async (applicationId: string) => {
  const application = await db.application.findFirst({
    where: { id: applicationId, deletedAt: null, status: { in: ['OFFERED', 'ADMITTED'] } },
    include: {
      events: { where: { toStatus: 'OFFERED' }, orderBy: { createdAt: 'desc' }, take: 1 },
    },
  });
  if (!application) return null;
  const [school, ops, session, fees] = await Promise.all([
    getSchoolProfile(),
    getOperations(),
    db.academicSession.findUnique({
      where: { name: application.sessionLabel },
      include: { terms: { where: { name: 'FIRST' } } },
    }),
    db.feeItem.findMany({
      where: {
        isActive: true,
        group: { in: ['ALL', application.entryLevel.startsWith('JSS') ? 'JUNIOR' : 'SENIOR'] },
      },
      orderBy: { sortOrder: 'asc' },
    }),
  ]);
  const offeredAt =
    application.events[0]?.createdAt ?? application.decidedAt ?? application.updatedAt;
  return {
    application,
    school,
    ops,
    offeredAt,
    deadline: new Date(offeredAt.getTime() + ops.offerAcceptanceDays * 86_400_000),
    resumption: session?.terms[0]?.startsOn ?? null,
    entryLevelLabel: CLASS_LEVEL_LABEL[application.entryLevel],
    fees,
  };
};

// ── Staff: sessions ─────────────────────────────────────────────────────────

export const listAssessmentSlots = async (actor: ServiceActor) => {
  assertCan(actor, 'application.read');
  const slots = await db.assessmentSlot.findMany({
    orderBy: { startsAt: 'desc' },
    take: 60,
    include: {
      applications: {
        where: { deletedAt: null, status: { notIn: ['DECLINED', 'WITHDRAWN'] } },
        select: { id: true, reference: true, firstName: true, lastName: true, entryLevel: true },
      },
    },
  });
  const now = Date.now();
  return slots.map((slot) => ({ ...slot, isPast: slot.startsAt.getTime() < now }));
};

/** Next Saturday, 09:00 Lagos time: the usual day for entrance assessments. */
export const nextAssessmentSaturday = (from = new Date()) => {
  const date = new Date(from);
  date.setDate(date.getDate() + ((6 - date.getDay() + 7) % 7 || 7));
  date.setHours(9, 0, 0, 0);
  return date;
};

const slotData = (data: z.output<typeof assessmentSlotSchema>) => ({
  startsAt: lagosLocalToDate(data.startsAt),
  durationMinutes: data.durationMinutes,
  location: data.location,
  capacity: data.capacity,
  entryLevels: data.entryLevels as ClassLevel[],
  isOpen: data.isOpen,
});

export const createAssessmentSlot = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'application.update');
  const data = parseWith(assessmentSlotSchema, input);
  return db.$transaction(async (tx) => {
    const slot = await tx.assessmentSlot.create({
      data: { ...slotData(data), createdById: actor.id },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'CREATE',
        entityType: 'AssessmentSlot',
        entityId: slot.id,
        entityLabel: `${formatDateTime(slot.startsAt)} ${slot.location}`,
        after: { capacity: slot.capacity, levels: slot.entryLevels },
        ...auditContextFor(actor),
      },
      tx,
    );
    return slot;
  });
};

export const updateAssessmentSlot = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'application.update');
  const data = parseWith(assessmentSlotSchema, input);
  return db.$transaction(async (tx) => {
    const existing = await tx.assessmentSlot.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Assessment session');
    const taken = await tx.application.count({
      where: { slotId: id, deletedAt: null, status: { notIn: ['DECLINED', 'WITHDRAWN'] } },
    });
    if (data.capacity < taken) {
      throw new ValidationError([
        {
          path: 'capacity',
          message: `${taken} children are already booked; the capacity cannot go below that.`,
        },
      ]);
    }
    const next = slotData(data);
    if (taken > 0 && next.startsAt.getTime() !== existing.startsAt.getTime()) {
      throw new PreconditionFailedError(
        'Children are booked on this session, so its time cannot change. Close it and open a new one, then contact the families.',
      );
    }
    const updated = await tx.assessmentSlot.update({ where: { id }, data: next });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'AssessmentSlot',
        entityId: id,
        entityLabel: `${formatDateTime(updated.startsAt)} ${updated.location}`,
        before: { capacity: existing.capacity, isOpen: existing.isOpen },
        after: { capacity: updated.capacity, isOpen: updated.isOpen },
        ...auditContextFor(actor),
      },
      tx,
    );
    return updated;
  });
};

/** Fee, booking, offer and documents for the staff application page. */
export const getApplicationExtras = async (actor: ServiceActor, applicationId: string) => {
  assertCan(actor, 'application.read');
  const [application, documents, ops] = await Promise.all([
    db.application.findUnique({
      where: { id: applicationId },
      select: {
        applicationFeePaidAt: true,
        offerAcceptedAt: true,
        status: true,
        slot: { select: { startsAt: true, location: true } },
        payments: {
          where: { status: 'SUCCESS' },
          select: { receiptNumber: true, amountKobo: true, purpose: true, paidAt: true },
        },
      },
    }),
    listApplicationDocuments(actor, applicationId),
    getOperations(),
  ]);
  return {
    application,
    documents,
    feeKobo: applicationFeeKobo(ops),
    acceptanceKobo: acceptanceFeeKobo(ops),
  };
};
