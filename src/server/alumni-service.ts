import 'server-only';

import { NotFoundError, ValidationError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { genericEmail, sendMail, staffNoticeEmail } from '@/lib/mailer';
import { enforceRateLimit } from '@/lib/rate-limit';
import { assertCan } from '@/lib/rbac/guard';
import type { ClientInfo } from '@/lib/request';
import { alumniRegistrationSchema, alumniReviewSchema } from '@/lib/validation/community';
import type { AlumniStatus, Prisma } from '@/generated/prisma/client';

import { alertSecurityEvent } from './security-alerts';
import { getSchoolProfile } from './settings-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * The alumni network (recommendation 53). Old students register; staff
 * approve them, and choose which stories (given with consent) appear on
 * the alumni page.
 */

const appUrl = (path: string) => `${serverEnv.APP_URL.replace(/\/$/, '')}${path}`;

/**
 * Registers an old student. An address that is already registered gets the
 * same reply and an email instead of a change, so the form neither reveals
 * who is registered nor lets anyone overwrite someone else's details.
 */
export const registerAlumni = async (input: unknown, client: ClientInfo) => {
  await enforceRateLimit('public-form', `alumni:${client.ipAddress ?? 'unknown'}`);
  const data = parseWith(alumniRegistrationSchema, input);
  const school = await getSchoolProfile();

  const existing = await db.alumniProfile.findUnique({
    where: { email: data.email },
    select: { id: true },
  });
  if (existing) {
    await sendMail({
      to: data.email,
      ...genericEmail(school.schoolName, 'You are already on our alumni list', [
        `Dear ${data.firstName},`,
        'Someone (probably you) tried to register this email address on our alumni page again. You are already registered, so nothing changed.',
        `To update your details, reply to this email or write to ${school.email}.`,
      ]),
    });
    return { received: true };
  }

  const profile = await db.$transaction(async (tx) => {
    const created = await tx.alumniProfile.create({
      data: {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phone: data.phone ?? null,
        graduationYear: data.graduationYear,
        lastClass: data.lastClass ?? null,
        occupation: data.occupation ?? null,
        city: data.city ?? null,
        story: data.story ?? null,
        storyConsent: Boolean(data.story) && data.storyConsent,
        offers: data.offers,
        contactConsent: data.contactConsent,
        ipAddress: client.ipAddress ?? null,
      },
      select: { id: true },
    });
    await recordAudit(
      {
        actor: { userId: null, label: data.email, type: 'PUBLIC' },
        action: 'SUBMITTED',
        entityType: 'AlumniProfile',
        entityId: created.id,
        entityLabel: `${data.firstName} ${data.lastName}, class of ${data.graduationYear}`,
        ipAddress: client.ipAddress,
        userAgent: client.userAgent,
        requestId: client.requestId,
      },
      tx,
    );
    return created;
  });

  await sendMail({
    to: data.email,
    ...genericEmail(school.schoolName, 'Welcome back to the family', [
      `Dear ${data.firstName},`,
      `Thank you for joining the ${school.schoolName} alumni network. A member of staff will confirm your details shortly.`,
      'You can ask us to change or remove your details at any time by replying to this email.',
    ]),
  });
  if (serverEnv.SCHOOL_NOTIFY_EMAIL) {
    await sendMail({
      to: serverEnv.SCHOOL_NOTIFY_EMAIL,
      ...staffNoticeEmail(school.schoolName, 'New alumni sign-up', [
        `${data.firstName} ${data.lastName} (class of ${data.graduationYear}) joined the alumni list.`,
        `Review it at ${appUrl('/admin/alumni')}`,
      ]),
    });
  }
  return { received: true, id: profile.id };
};

/** Stories shown on the alumni page: approved, consented to, and chosen by staff. */
export const listPublishedStories = async () => {
  const rows = await db.alumniProfile.findMany({
    where: { status: 'APPROVED', storyConsent: true, storyPublished: true, story: { not: null } },
    orderBy: [{ graduationYear: 'desc' }, { reviewedAt: 'desc' }],
    take: 12,
    select: {
      id: true,
      firstName: true,
      lastName: true,
      graduationYear: true,
      occupation: true,
      city: true,
      story: true,
    },
  });
  // First name and initial only on the public page.
  return rows.map((row) => ({
    id: row.id,
    name: `${row.firstName} ${row.lastName.charAt(0)}.`,
    graduationYear: row.graduationYear,
    occupation: row.occupation,
    city: row.city,
    story: row.story ?? '',
  }));
};

export const alumniStats = async () => {
  const [members, years] = await Promise.all([
    db.alumniProfile.count({ where: { status: 'APPROVED' } }),
    db.alumniProfile.findMany({
      where: { status: 'APPROVED' },
      distinct: ['graduationYear'],
      select: { graduationYear: true },
    }),
  ]);
  return { members, classes: years.length };
};

export const listAlumni = async (
  actor: ServiceActor,
  filters: { status?: AlumniStatus | undefined; q?: string | undefined },
) => {
  assertCan(actor, 'alumni.manage');
  const q = filters.q?.trim();
  const where: Prisma.AlumniProfileWhereInput = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(q
      ? {
          OR: [
            { firstName: { contains: q, mode: 'insensitive' } },
            { lastName: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
            { occupation: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
  const [rows, pending] = await Promise.all([
    db.alumniProfile.findMany({
      where,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 200,
    }),
    db.alumniProfile.count({ where: { status: 'PENDING' } }),
  ]);
  return { rows, pending };
};

export const reviewAlumni = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'alumni.manage');
  const data = parseWith(alumniReviewSchema, input);
  return db.$transaction(async (tx) => {
    const existing = await tx.alumniProfile.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Alumni record');
    if (data.storyPublished && (!existing.storyConsent || !existing.story)) {
      throw new ValidationError([
        {
          path: 'storyPublished',
          message: 'Only a story the person agreed to share can be shown on the website.',
        },
      ]);
    }
    if (data.storyPublished && data.status !== 'APPROVED') {
      throw new ValidationError([
        { path: 'storyPublished', message: 'Approve the sign-up before showing the story.' },
      ]);
    }
    const updated = await tx.alumniProfile.update({
      where: { id },
      data: {
        status: data.status,
        storyPublished: data.storyPublished,
        reviewedById: auditActorFor(actor).userId,
        reviewedAt: new Date(),
      },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: existing.status === updated.status ? 'UPDATE' : 'STATUS_CHANGED',
        entityType: 'AlumniProfile',
        entityId: id,
        entityLabel: `${existing.firstName} ${existing.lastName}`,
        before: { status: existing.status, storyPublished: existing.storyPublished },
        after: { status: updated.status, storyPublished: updated.storyPublished },
        ...auditContextFor(actor),
      },
      tx,
    );
    return updated;
  });
};

/** Removes someone completely (for example, on request). */
export const deleteAlumni = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'alumni.manage');
  await db.$transaction(async (tx) => {
    const existing = await tx.alumniProfile.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Alumni record');
    await tx.alumniProfile.delete({ where: { id } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'AlumniProfile',
        entityId: id,
        entityLabel: `${existing.firstName} ${existing.lastName}`,
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

/** Approved alumni who agreed to be contacted, for the CSV download. */
export const exportAlumni = async (actor: ServiceActor) => {
  assertCan(actor, 'alumni.manage');
  const rows = await db.alumniProfile.findMany({
    where: { status: 'APPROVED', contactConsent: true },
    orderBy: [{ graduationYear: 'desc' }, { lastName: 'asc' }],
  });
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'EXPORTED',
    entityType: 'AlumniProfile',
    entityLabel: `${rows.length} alumni`,
    ...auditContextFor(actor),
  });
  await alertSecurityEvent(actor, {
    title: 'alumni list exported',
    detail: `${rows.length} alumni contact records were downloaded as CSV.`,
  });
  return rows;
};
