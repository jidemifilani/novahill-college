import 'server-only';

import { ConflictError, NotFoundError, PreconditionFailedError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { diffSnapshots, recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { isoDateToDate } from '@/lib/dates';
import { serverEnv } from '@/lib/env';
import { JOB_APPLICATION_STATUS_LABEL } from '@/lib/labels';
import { genericEmail, sendMail, staffNoticeEmail } from '@/lib/mailer';
import { enforceRateLimit } from '@/lib/rate-limit';
import { assertCan } from '@/lib/rbac/guard';
import type { ClientInfo } from '@/lib/request';
import { slugify } from '@/lib/utils';
import {
  jobApplicationSchema,
  jobApplicationUpdateSchema,
  jobPostingSchema,
} from '@/lib/validation/community';

import { nextJobApplicationReference } from './counter';
import { getSchoolProfile } from './settings-service';
import { checkUpload } from './storage-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * The careers page (recommendation 52): vacancies the school advertises,
 * and applications with a CV, handled in the staff area. CVs are private
 * files that only holders of career.manage can open.
 */

const appUrl = (path: string) => `${serverEnv.APP_URL.replace(/\/$/, '')}${path}`;
const MAX_CV_BYTES = 5 * 1024 * 1024;

/** Today in Lagos as a UTC-midnight date, to compare with @db.Date columns. */
const lagosToday = (now = new Date()) =>
  isoDateToDate(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(now));

const openWhere = (now = new Date()) => ({
  status: 'OPEN' as const,
  deletedAt: null,
  OR: [{ closesOn: null }, { closesOn: { gte: lagosToday(now) } }],
});

// ── Public ──────────────────────────────────────────────────────────────────

export const listOpenJobs = () =>
  db.jobPosting.findMany({
    where: openWhere(),
    orderBy: [{ closesOn: { sort: 'asc', nulls: 'last' } }, { publishedAt: 'desc' }],
    select: {
      slug: true,
      title: true,
      department: true,
      type: true,
      summary: true,
      salaryNote: true,
      closesOn: true,
    },
  });

/** An open vacancy, or (so old links explain themselves) a closed one. */
export const getJobForPublic = async (slug: string) => {
  const job = await db.jobPosting.findFirst({
    where: { slug, deletedAt: null, status: { in: ['OPEN', 'CLOSED'] } },
  });
  if (!job) return null;
  const today = lagosToday();
  const open = job.status === 'OPEN' && (!job.closesOn || job.closesOn >= today);
  return { ...job, open };
};

const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === 'string' ? value : undefined;
};

export const submitJobApplication = async (slug: string, form: FormData, client: ClientInfo) => {
  const ip = client.ipAddress ?? 'unknown';
  await enforceRateLimit('public-form', `job:${ip}`);
  const data = parseWith(jobApplicationSchema, {
    firstName: field(form, 'firstName'),
    lastName: field(form, 'lastName'),
    email: field(form, 'email'),
    phone: field(form, 'phone'),
    qualification: field(form, 'qualification'),
    experienceYears: field(form, 'experienceYears'),
    coverNote: field(form, 'coverNote'),
    consent: field(form, 'consent') ?? '',
    website: field(form, 'website') ?? '',
  });
  await enforceRateLimit('public-upload', `job:${ip}`);
  const cv = await checkUpload(form.get('cv'), {
    allowed: ['pdf'],
    maxBytes: MAX_CV_BYTES,
    field: 'cv',
  });

  const job = await getJobForPublic(slug);
  if (!job) throw new NotFoundError('Vacancy');
  if (!job.open) {
    throw new PreconditionFailedError(
      'This vacancy has closed, so it no longer takes applications.',
    );
  }
  const earlier = await db.jobApplication.findFirst({
    where: { jobId: job.id, email: data.email, status: { not: 'WITHDRAWN' } },
    select: { reference: true },
  });
  if (earlier) {
    throw new ConflictError(
      `You have already applied for this post (reference ${earlier.reference}). We will be in touch.`,
    );
  }

  const application = await db.$transaction(async (tx) => {
    const reference = await nextJobApplicationReference(tx, new Date().getUTCFullYear());
    const created = await tx.jobApplication.create({
      data: {
        reference,
        jobId: job.id,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phone: data.phone,
        qualification: data.qualification,
        experienceYears: data.experienceYears,
        coverNote: data.coverNote,
        ipAddress: client.ipAddress ?? null,
      },
      select: { id: true, reference: true },
    });
    const file = await tx.storedFile.create({
      data: {
        ownerType: 'JobApplication',
        ownerId: created.id,
        purpose: 'cv',
        fileName: `${reference}-${data.lastName}.pdf`.replace(/[^\p{L}\p{N}._-]/gu, '_'),
        contentType: cv.contentType,
        sizeBytes: cv.sizeBytes,
        sha256: cv.sha256,
        data: cv.bytes,
        isPublic: false,
      },
      select: { id: true },
    });
    await tx.jobApplication.update({ where: { id: created.id }, data: { cvFileId: file.id } });
    await recordAudit(
      {
        actor: { userId: null, label: data.email, type: 'PUBLIC' },
        action: 'SUBMITTED',
        entityType: 'JobApplication',
        entityId: created.id,
        entityLabel: `${reference} ${job.title}`,
        ipAddress: client.ipAddress,
        userAgent: client.userAgent,
        requestId: client.requestId,
      },
      tx,
    );
    return created;
  });

  const school = await getSchoolProfile();
  await sendMail({
    to: data.email,
    ...genericEmail(school.schoolName, `Application received: ${job.title}`, [
      `Dear ${data.firstName},`,
      `Thank you for applying to be our ${job.title}. Your reference is ${application.reference}.`,
      'We read every application. If you are shortlisted, we will contact you by phone or email to arrange an interview.',
    ]),
  });
  if (serverEnv.SCHOOL_NOTIFY_EMAIL) {
    await sendMail({
      to: serverEnv.SCHOOL_NOTIFY_EMAIL,
      ...staffNoticeEmail(school.schoolName, `Job application: ${job.title}`, [
        `${data.firstName} ${data.lastName} applied (${application.reference}).`,
        `Read it at ${appUrl(`/admin/careers/applications/${application.id}`)}`,
      ]),
    });
  }
  return { reference: application.reference };
};

// ── Staff ───────────────────────────────────────────────────────────────────

export const listJobsForStaff = async (actor: ServiceActor) => {
  assertCan(actor, 'career.manage');
  const jobs = await db.jobPosting.findMany({
    where: { deletedAt: null },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    include: { _count: { select: { applications: true } } },
  });
  const fresh = await db.jobApplication.groupBy({
    by: ['jobId'],
    where: { status: 'NEW' },
    _count: true,
  });
  const freshBy = new Map(fresh.map((row) => [row.jobId, row._count]));
  return jobs.map((job) => ({
    ...job,
    applicationCount: job._count.applications,
    newCount: freshBy.get(job.id) ?? 0,
  }));
};

export const getJobForStaff = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'career.manage');
  const job = await db.jobPosting.findFirst({
    where: { id, deletedAt: null },
    include: {
      applications: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          reference: true,
          firstName: true,
          lastName: true,
          qualification: true,
          experienceYears: true,
          status: true,
          createdAt: true,
        },
      },
    },
  });
  if (!job) throw new NotFoundError('Vacancy');
  return job;
};

const uniqueSlug = async (title: string, ignoreId?: string) => {
  const base = slugify(title).slice(0, 100) || 'vacancy';
  for (let n = 1; n < 50; n += 1) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const clash = await db.jobPosting.findFirst({
      where: { slug, ...(ignoreId ? { id: { not: ignoreId } } : {}) },
      select: { id: true },
    });
    if (!clash) return slug;
  }
  return `${base}-${Date.now()}`;
};

const snapshot = (job: {
  title: string;
  department: string;
  type: string;
  status: string;
  closesOn: Date | null;
  salaryNote: string | null;
}) => ({
  title: job.title,
  department: job.department,
  type: job.type,
  status: job.status,
  closesOn: job.closesOn ? job.closesOn.toISOString().slice(0, 10) : null,
  salaryNote: job.salaryNote,
});

export const saveJob = async (actor: ServiceActor, id: string | null, input: unknown) => {
  assertCan(actor, 'career.manage');
  const data = parseWith(jobPostingSchema, input);
  const values = {
    title: data.title,
    department: data.department,
    type: data.type,
    summary: data.summary,
    description: data.description,
    requirements: data.requirements,
    salaryNote: data.salaryNote ?? null,
    closesOn: data.closesOn ? isoDateToDate(data.closesOn) : null,
    status: data.status,
  };
  if (!id) {
    const slug = await uniqueSlug(data.title);
    return db.$transaction(async (tx) => {
      const job = await tx.jobPosting.create({
        data: {
          ...values,
          slug,
          publishedAt: data.status === 'OPEN' ? new Date() : null,
          createdById: auditActorFor(actor).userId,
        },
      });
      await recordAudit(
        {
          actor: auditActorFor(actor),
          action: 'CREATE',
          entityType: 'JobPosting',
          entityId: job.id,
          entityLabel: job.title,
          after: snapshot(job),
          ...auditContextFor(actor),
        },
        tx,
      );
      return job;
    });
  }
  return db.$transaction(async (tx) => {
    const existing = await tx.jobPosting.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundError('Vacancy');
    const job = await tx.jobPosting.update({
      where: { id },
      data: {
        ...values,
        publishedAt: existing.publishedAt ?? (data.status === 'OPEN' ? new Date() : null),
      },
    });
    const diff = diffSnapshots(snapshot(existing), snapshot(job));
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: existing.status !== job.status && job.status === 'OPEN' ? 'PUBLISH' : 'UPDATE',
        entityType: 'JobPosting',
        entityId: id,
        entityLabel: job.title,
        before: diff.before,
        after: diff.after,
        ...auditContextFor(actor),
      },
      tx,
    );
    return job;
  });
};

export const deleteJob = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'career.manage');
  await db.$transaction(async (tx) => {
    const job = await tx.jobPosting.findFirst({ where: { id, deletedAt: null } });
    if (!job) throw new NotFoundError('Vacancy');
    await tx.jobPosting.update({
      where: { id },
      data: { deletedAt: new Date(), status: 'CLOSED' },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'JobPosting',
        entityId: id,
        entityLabel: job.title,
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

export const getJobApplication = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'career.manage');
  const application = await db.jobApplication.findUnique({
    where: { id },
    include: { job: { select: { id: true, title: true, department: true } } },
  });
  if (!application) throw new NotFoundError('Application');
  return application;
};

export const updateJobApplication = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'career.manage');
  const data = parseWith(jobApplicationUpdateSchema, input);
  return db.$transaction(async (tx) => {
    const existing = await tx.jobApplication.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Application');
    const updated = await tx.jobApplication.update({
      where: { id },
      data: { status: data.status, staffNotes: data.staffNotes ?? null },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: existing.status === updated.status ? 'UPDATE' : 'STATUS_CHANGED',
        entityType: 'JobApplication',
        entityId: id,
        entityLabel: existing.reference,
        before: { status: JOB_APPLICATION_STATUS_LABEL[existing.status] },
        after: {
          status: JOB_APPLICATION_STATUS_LABEL[updated.status],
          notesChanged: existing.staffNotes !== updated.staffNotes,
        },
        ...auditContextFor(actor),
      },
      tx,
    );
    return updated;
  });
};
