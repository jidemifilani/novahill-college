import 'server-only';
import { parseWith } from '@/lib/api/validate';

import {
  AppError,
  ConflictError,
  NotFoundError,
  PreconditionFailedError,
  ValidationError,
} from '@/lib/api/errors';
import { recordAudit } from '@/lib/audit';
import { formatDate, formatDateTime } from '@/lib/utils';
import type { RequestContext } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { isoDateToDate, lagosLocalToDate } from '@/lib/dates';
import { serverEnv } from '@/lib/env';
import {
  APPLICATION_STATUS_GUIDANCE,
  APPLICATION_STATUS_LABEL,
  APPLICATION_TRANSITIONS,
  CLASS_LEVEL_LABEL,
} from '@/lib/labels';
import { logger } from '@/lib/logger';
import {
  applicationReceivedEmail,
  applicationStatusEmail,
  sendMail,
  staffNoticeEmail,
} from '@/lib/mailer';
import { enforceRateLimit } from '@/lib/rate-limit';
import { assertCan } from '@/lib/rbac/guard';
import { applicationUpdateSchema } from '@/lib/validation/admin';
import type { ApplicationData } from '@/lib/validation/public';
import type { ApplicationStatus, Prisma } from '@/generated/prisma/client';

import { nextApplicationReference } from './counter';
import { getSchoolProfile } from './settings-service';
import { createStudentRecord } from './student-service';
import { notify } from './notifications';
import { getOperations } from './operations-service';
import { linkGuardianAtEnrolment, sendEnrolmentInvite } from './parent-service';
import { alertSecurityEvent } from './security-alerts';
import { auditActorFor, auditContextFor, type Paginated, type ServiceActor } from './types';

/** Online admissions: public submission and status checks, staff review and enrolment. */

const OPEN_STATUSES: ApplicationStatus[] = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'EXAM_SCHEDULED',
  'OFFERED',
];

const statusUrl = (reference: string) =>
  `${serverEnv.APP_URL}/admissions/status?reference=${encodeURIComponent(reference)}`;

export const submitApplication = async (
  data: ApplicationData,
  context: RequestContext,
): Promise<{ reference: string }> => {
  // IP buckets only when the IP is known; otherwise every visitor would share one bucket.
  if (context.ipAddress) await enforceRateLimit('application-submit', context.ipAddress);
  await enforceRateLimit('application-submit', `email:${data.guardianEmail}`);

  const school = await getSchoolProfile();
  if (!school.admissionsOpen) {
    throw new PreconditionFailedError(
      'Online applications are closed at the moment. Please call the admissions office to join the waiting list.',
    );
  }

  const duplicate = await db.application.findFirst({
    where: {
      deletedAt: null,
      status: { in: OPEN_STATUSES },
      guardianEmail: data.guardianEmail,
      firstName: { equals: data.firstName, mode: 'insensitive' },
      lastName: { equals: data.lastName, mode: 'insensitive' },
      dateOfBirth: isoDateToDate(data.dateOfBirth),
    },
    select: { id: true },
  });
  if (duplicate) {
    throw new ConflictError(
      'An application for this child is already in progress. Check your email for its reference number, or contact admissions if you need to change it.',
    );
  }

  const application = await db.$transaction(async (tx) => {
    const reference = await nextApplicationReference(tx, school.admissionsSession);

    const created = await tx.application.create({
      data: {
        reference,
        entryLevel: data.entryLevel,
        preferredStream: data.preferredStream,
        sessionLabel: school.admissionsSession,
        firstName: data.firstName,
        middleName: data.middleName ?? null,
        lastName: data.lastName,
        gender: data.gender,
        dateOfBirth: isoDateToDate(data.dateOfBirth),
        previousSchool: data.previousSchool,
        lastClassCompleted: data.lastClassCompleted ?? null,
        guardianName: data.guardianName,
        guardianRelationship: data.guardianRelationship,
        guardianPhone: data.guardianPhone,
        guardianEmail: data.guardianEmail,
        address: data.address,
        stateOfOrigin: data.stateOfOrigin ?? null,
        medicalNotes: data.medicalNotes ?? null,
        howHeard: data.howHeard ?? null,
        ipAddress: context.ipAddress ?? null,
        events: { create: { toStatus: 'SUBMITTED', note: 'Submitted online' } },
      },
      select: { id: true, reference: true },
    });

    await recordAudit(
      {
        actor: { userId: null, label: data.guardianEmail, type: 'PUBLIC' },
        action: 'SUBMITTED',
        entityType: 'Application',
        entityId: created.id,
        entityLabel: `${reference} ${data.firstName} ${data.lastName}`,
        after: { reference, entryLevel: data.entryLevel, preferredStream: data.preferredStream },
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      },
      tx,
    );
    return created;
  });

  const applicant = `${data.firstName} ${data.lastName}`;
  await sendMail({
    to: data.guardianEmail,
    ...applicationReceivedEmail(
      school.schoolName,
      data.guardianName,
      applicant,
      application.reference,
      statusUrl(application.reference),
    ),
  });
  // The email above is the record; WhatsApp (or SMS) is the nudge.
  await notify(
    { name: data.guardianName, phone: data.guardianPhone },
    'application_received',
    {
      guardian: data.guardianName,
      applicant,
      reference: application.reference,
      url: statusUrl(application.reference),
    },
    { channels: 'instant', subject: { type: 'Application', id: application.id } },
  );
  if (serverEnv.SCHOOL_NOTIFY_EMAIL) {
    await sendMail({
      to: serverEnv.SCHOOL_NOTIFY_EMAIL,
      ...staffNoticeEmail(school.schoolName, `New application ${application.reference}`, [
        `${applicant} applied for ${CLASS_LEVEL_LABEL[data.entryLevel]}.`,
        `Review it at ${serverEnv.APP_URL}/admin/admissions/${application.id}`,
      ]),
    });
  }

  return { reference: application.reference };
};

export type PublicApplicationStatus = {
  /** Used by the route to grant the applicant cookie; never sent to the browser. */
  applicationId: string;
  reference: string;
  applicantFirstName: string;
  entryLevel: string;
  status: ApplicationStatus;
  statusLabel: string;
  guidance: string;
  submittedAt: Date;
  examDate: Date | null;
  timeline: { status: string; at: Date }[];
};

/**
 * Public status checker. Needs both the reference and the guardian's email,
 * and returns the same "not found" for a wrong email as for a wrong reference.
 * Staff notes are never included.
 */
export const findApplicationStatus = async (
  reference: string,
  guardianEmail: string,
  context: RequestContext,
): Promise<PublicApplicationStatus> => {
  if (context.ipAddress) await enforceRateLimit('application-status', context.ipAddress);
  // Always limit guesses against one reference, so emails cannot be enumerated.
  await enforceRateLimit('application-status', `ref:${reference}`);

  const application = await db.application.findFirst({
    where: { reference, guardianEmail, deletedAt: null },
    select: {
      id: true,
      reference: true,
      firstName: true,
      entryLevel: true,
      status: true,
      createdAt: true,
      examDate: true,
      events: { orderBy: { createdAt: 'asc' }, select: { toStatus: true, createdAt: true } },
    },
  });
  if (!application) {
    throw new AppError(
      'NOT_FOUND',
      404,
      'We could not find an application with that reference and email address. Check both against your confirmation email.',
    );
  }

  return {
    applicationId: application.id,
    reference: application.reference,
    applicantFirstName: application.firstName,
    entryLevel: CLASS_LEVEL_LABEL[application.entryLevel],
    status: application.status,
    statusLabel: APPLICATION_STATUS_LABEL[application.status],
    guidance: APPLICATION_STATUS_GUIDANCE[application.status],
    submittedAt: application.createdAt,
    examDate: application.status === 'EXAM_SCHEDULED' ? application.examDate : null,
    timeline: application.events.map((event) => ({
      status: APPLICATION_STATUS_LABEL[event.toStatus],
      at: event.createdAt,
    })),
  };
};

// ── Staff ───────────────────────────────────────────────────────────────────

export type ApplicationListItem = {
  id: string;
  reference: string;
  applicant: string;
  entryLevel: string;
  status: ApplicationStatus;
  guardianName: string;
  guardianPhone: string;
  createdAt: Date;
};

export const listApplications = async (
  actor: ServiceActor,
  filters: {
    status?: ApplicationStatus | undefined;
    q?: string | undefined;
    page: number;
    pageSize: number;
  },
): Promise<Paginated<ApplicationListItem>> => {
  assertCan(actor, 'application.read');
  const q = filters.q?.trim();
  const where: Prisma.ApplicationWhereInput = {
    deletedAt: null,
    ...(filters.status ? { status: filters.status } : {}),
    ...(q
      ? {
          OR: [
            { reference: { contains: q.toUpperCase() } },
            { firstName: { contains: q, mode: 'insensitive' } },
            { lastName: { contains: q, mode: 'insensitive' } },
            { guardianName: { contains: q, mode: 'insensitive' } },
            { guardianEmail: { contains: q.toLowerCase() } },
          ],
        }
      : {}),
  };
  const [total, rows] = await Promise.all([
    db.application.count({ where }),
    db.application.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
      select: {
        id: true,
        reference: true,
        firstName: true,
        lastName: true,
        entryLevel: true,
        status: true,
        guardianName: true,
        guardianPhone: true,
        createdAt: true,
      },
    }),
  ]);
  return {
    total,
    page: filters.page,
    pageSize: filters.pageSize,
    items: rows.map((row) => ({
      id: row.id,
      reference: row.reference,
      applicant: `${row.firstName} ${row.lastName}`,
      entryLevel: CLASS_LEVEL_LABEL[row.entryLevel],
      status: row.status,
      guardianName: row.guardianName,
      guardianPhone: row.guardianPhone,
      createdAt: row.createdAt,
    })),
  };
};

export const countApplicationsByStatus = async (actor: ServiceActor) => {
  assertCan(actor, 'application.read');
  const groups = await db.application.groupBy({
    by: ['status'],
    where: { deletedAt: null },
    _count: { _all: true },
  });
  return Object.fromEntries(groups.map((group) => [group.status, group._count._all])) as Partial<
    Record<ApplicationStatus, number>
  >;
};

export const getApplication = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'application.read');
  const application = await db.application.findFirst({
    where: { id, deletedAt: null },
    include: {
      events: {
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { firstName: true, lastName: true } } },
      },
      student: { select: { id: true, admissionNumber: true } },
    },
  });
  if (!application) throw new NotFoundError('Application');
  return application;
};

export const updateApplicationStatus = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'application.update');
  const data = parseWith(applicationUpdateSchema, input);

  const result = await db.$transaction(async (tx) => {
    const existing = await tx.application.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundError('Application');

    const statusChanged = data.status !== existing.status;
    if (statusChanged && !APPLICATION_TRANSITIONS[existing.status].includes(data.status)) {
      throw new ValidationError(
        [
          {
            path: 'status',
            message: `An application that is "${APPLICATION_STATUS_LABEL[existing.status]}" cannot move to "${APPLICATION_STATUS_LABEL[data.status]}".`,
          },
        ],
        'That status change is not allowed.',
      );
    }
    if (data.status === 'ADMITTED' && !statusChanged) {
      throw new PreconditionFailedError('This applicant is already admitted.');
    }

    const examDate = data.examDate ? lagosLocalToDate(data.examDate) : existing.examDate;
    const updated = await tx.application.update({
      where: { id },
      data: {
        status: data.status,
        examDate,
        ...(data.status === 'OFFERED' || data.status === 'DECLINED' || data.status === 'ADMITTED'
          ? { decidedAt: new Date() }
          : {}),
        ...(data.note
          ? {
              reviewerNotes: [existing.reviewerNotes, data.note]
                .filter(Boolean)
                .join('\n\n')
                .slice(0, 2000),
            }
          : {}),
      },
    });

    await tx.applicationEvent.create({
      data: {
        applicationId: id,
        fromStatus: existing.status,
        toStatus: data.status,
        note: data.note ?? null,
        actorId: actor.id,
      },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: statusChanged ? 'STATUS_CHANGED' : 'UPDATE',
        entityType: 'Application',
        entityId: id,
        entityLabel: `${existing.reference} ${existing.firstName} ${existing.lastName}`,
        before: { status: existing.status, examDate: existing.examDate },
        after: { status: updated.status, examDate: updated.examDate, note: data.note ?? null },
        ...auditContextFor(actor),
      },
      tx,
    );
    return { updated, statusChanged };
  });

  if (result.statusChanged) {
    const school = await getSchoolProfile();
    const app = result.updated;
    await sendMail({
      to: app.guardianEmail,
      ...applicationStatusEmail(
        school.schoolName,
        app.guardianName,
        app.reference,
        APPLICATION_STATUS_LABEL[app.status],
        APPLICATION_STATUS_GUIDANCE[app.status],
        statusUrl(app.reference),
      ),
    });
    const applicant = `${app.firstName} ${app.lastName}`;
    const subject = { type: 'Application', id: app.id };
    if (app.status === 'EXAM_SCHEDULED' && app.examDate) {
      await notify(
        { name: app.guardianName, phone: app.guardianPhone },
        'assessment_scheduled',
        {
          guardian: app.guardianName,
          applicant,
          when: formatDateTime(app.examDate),
          url: statusUrl(app.reference),
        },
        { channels: 'instant', subject },
      );
    } else if (app.status === 'OFFERED') {
      const ops = await getOperations();
      await notify(
        { name: app.guardianName, phone: app.guardianPhone },
        'offer_made',
        {
          guardian: app.guardianName,
          applicant,
          deadline: formatDate(new Date(Date.now() + ops.offerAcceptanceDays * 86_400_000)),
          url: statusUrl(app.reference),
        },
        { channels: 'instant', subject },
      );
    }
  }
  return result.updated;
};

export const archiveApplication = async (actor: ServiceActor, id: string): Promise<void> => {
  assertCan(actor, 'application.delete');
  await db.$transaction(async (tx) => {
    const existing = await tx.application.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundError('Application');
    await tx.application.update({ where: { id }, data: { deletedAt: new Date() } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'Application',
        entityId: id,
        entityLabel: `${existing.reference} ${existing.firstName} ${existing.lastName}`,
        before: { status: existing.status },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

/**
 * Turns an offered or admitted applicant into a student record in one
 * transaction: the student, the ADMITTED status, the history entry and the
 * audit trail all commit together or not at all.
 */
export const enrollApplicant = async (actor: ServiceActor, id: string, classId: string) => {
  assertCan(actor, 'application.enroll');
  assertCan(actor, 'student.create');

  const outcome = await db.$transaction(async (tx) => {
    const application = await tx.application.findFirst({
      where: { id, deletedAt: null },
      include: { student: { select: { id: true } } },
    });
    if (!application) throw new NotFoundError('Application');
    if (application.student) throw new ConflictError('This applicant has already been enrolled.');
    if (application.status !== 'OFFERED' && application.status !== 'ADMITTED') {
      throw new PreconditionFailedError(
        'Only applicants who have been offered a place can be enrolled.',
      );
    }

    const schoolClass = await tx.schoolClass.findUnique({
      where: { id: classId },
      select: { level: true, name: true },
    });
    if (!schoolClass) throw new NotFoundError('Class');
    if (schoolClass.level !== application.entryLevel) {
      throw new ValidationError([
        {
          path: 'classId',
          message: `This applicant applied for ${CLASS_LEVEL_LABEL[application.entryLevel]}; choose a ${CLASS_LEVEL_LABEL[application.entryLevel]} class.`,
        },
      ]);
    }

    const created = await createStudentRecord(tx, actor, {
      firstName: application.firstName,
      middleName: application.middleName ?? undefined,
      lastName: application.lastName,
      gender: application.gender,
      dateOfBirth: application.dateOfBirth.toISOString().slice(0, 10),
      classId,
      status: 'ACTIVE',
      house: undefined,
      guardianName: application.guardianName,
      guardianPhone: application.guardianPhone,
      guardianEmail: application.guardianEmail,
      address: application.address,
      previousSchool: application.previousSchool || undefined,
      stateOfOrigin: application.stateOfOrigin ?? undefined,
      medicalNotes: application.medicalNotes?.slice(0, 600) ?? undefined,
      lga: undefined,
      religion: undefined,
      bloodGroup: undefined,
      genotype: undefined,
      leftOn: undefined,
      leavingNote: undefined,
      applicationId: application.id,
    });

    if (application.status !== 'ADMITTED') {
      await tx.application.update({
        where: { id },
        data: { status: 'ADMITTED', decidedAt: new Date() },
      });
      await tx.applicationEvent.create({
        data: {
          applicationId: id,
          fromStatus: application.status,
          toStatus: 'ADMITTED',
          note: `Enrolled into ${schoolClass.name}`,
          actorId: actor.id,
        },
      });
    }
    // The applying parent gets a parent-portal account linked to the child.
    const invite = await linkGuardianAtEnrolment(tx, created.id, application);
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: invite.token ? 'INVITED' : 'LINKED',
        entityType: 'Guardian',
        entityId: invite.guardianId,
        entityLabel: invite.email,
        after: { student: created.admissionNumber, atEnrolment: true },
        ...auditContextFor(actor),
      },
      tx,
    );
    logger.info('Applicant enrolled', {
      applicationId: id,
      admissionNumber: created.admissionNumber,
    });
    return { created, invite, childName: `${application.firstName} ${application.lastName}` };
  });
  await sendEnrolmentInvite(outcome.invite, outcome.childName);
  return outcome.created;
};

export const exportApplications = async (actor: ServiceActor) => {
  assertCan(actor, 'application.export');
  const rows = await db.application.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'EXPORTED',
    entityType: 'Application',
    entityLabel: `${rows.length} applications`,
    ...auditContextFor(actor),
  });
  await alertSecurityEvent(actor, {
    title: 'applications exported',
    detail: `${rows.length} admission applications, including guardian contact details, were downloaded as CSV.`,
  });
  return rows;
};
