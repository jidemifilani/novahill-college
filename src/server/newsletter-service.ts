import 'server-only';

import { timingSafeEqual } from 'node:crypto';

import { NotFoundError, PreconditionFailedError, ValidationError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { keyedHash } from '@/lib/auth/secret-box';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { genericEmail, newsletterEmail, sendMail, sendMailOrThrow } from '@/lib/mailer';
import { enforceRateLimit } from '@/lib/rate-limit';
import { assertCan } from '@/lib/rbac/guard';
import type { ClientInfo } from '@/lib/request';
import { formatDate } from '@/lib/utils';
import { issueSchema, newsletterTokenSchema, subscribeSchema } from '@/lib/validation/newsletter';

import { getSchoolProfile } from './settings-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * The termly newsletter (recommendation 58). It reuses published news posts:
 * staff write a short introduction and pick the posts. It goes to parents
 * with a portal account (unless they switch it off) and to anyone who
 * subscribed on the website and confirmed by email. Every email has a
 * signed unsubscribe link that needs no sign-in.
 */

const appUrl = (path: string) => `${serverEnv.APP_URL.replace(/\/$/, '')}${path}`;
type Purpose = 'confirm' | 'unsubscribe';

const tokenFor = (email: string, purpose: Purpose) =>
  keyedHash(email.toLowerCase(), serverEnv.AUTH_SECRET, `newsletter-${purpose}`).slice(0, 32);

export const newsletterLink = (email: string, purpose: Purpose) =>
  appUrl(
    `/newsletter/${purpose}?e=${Buffer.from(email.toLowerCase()).toString('base64url')}&t=${tokenFor(email, purpose)}`,
  );

/** The email address a signed link was made for, or a validation error. */
const emailFromLink = (input: unknown, purpose: Purpose): string => {
  const parsed = newsletterTokenSchema.safeParse(input);
  const invalid = new ValidationError(
    [{ path: 'form', message: 'This link is not valid. Copy the whole link from the email.' }],
    'This link is not valid.',
  );
  if (!parsed.success) throw invalid;
  const email = Buffer.from(parsed.data.e, 'base64url').toString('utf8').toLowerCase();
  const expected = Buffer.from(tokenFor(email, purpose));
  const given = Buffer.from(parsed.data.t);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw invalid;
  return email;
};

// ── Public ──────────────────────────────────────────────────────────────────

/** Sign-up: always the same reply; the confirmation email decides. */
export const subscribe = async (input: unknown, client: ClientInfo) => {
  await enforceRateLimit('public-form', `newsletter:${client.ipAddress ?? 'unknown'}`);
  const data = parseWith(subscribeSchema, input);
  const existing = await db.newsletterSubscriber.findUnique({ where: { email: data.email } });
  if (existing?.status === 'ACTIVE') return { received: true };
  await db.newsletterSubscriber.upsert({
    where: { email: data.email },
    create: { email: data.email, name: data.name ?? null },
    update: { status: 'PENDING', name: data.name ?? existing?.name ?? null },
  });
  const school = await getSchoolProfile();
  await sendMail({
    to: data.email,
    ...genericEmail(
      school.schoolName,
      'Confirm your newsletter subscription',
      [
        `Someone (we hope you) asked to receive the ${school.schoolName} newsletter at this address.`,
        'Press the button to confirm. If it was not you, ignore this email and nothing will be sent.',
      ],
      { url: newsletterLink(data.email, 'confirm'), label: 'Confirm my subscription' },
    ),
  });
  return { received: true };
};

export const confirmSubscription = async (input: unknown) => {
  const email = emailFromLink(input, 'confirm');
  await db.$transaction(async (tx) => {
    const subscriber = await tx.newsletterSubscriber.upsert({
      where: { email },
      create: { email, status: 'ACTIVE', confirmedAt: new Date() },
      update: { status: 'ACTIVE', confirmedAt: new Date(), unsubscribedAt: null },
    });
    await recordAudit(
      {
        actor: { userId: null, label: email, type: 'PUBLIC' },
        action: 'SUBMITTED',
        entityType: 'NewsletterSubscriber',
        entityId: subscriber.id,
        entityLabel: 'Subscribed',
      },
      tx,
    );
  });
  return { email };
};

/** Works for website subscribers and parents alike. */
export const unsubscribe = async (input: unknown) => {
  const email = emailFromLink(input, 'unsubscribe');
  await db.$transaction(async (tx) => {
    const subscriber = await tx.newsletterSubscriber.upsert({
      where: { email },
      create: { email, status: 'UNSUBSCRIBED', unsubscribedAt: new Date() },
      update: { status: 'UNSUBSCRIBED', unsubscribedAt: new Date() },
    });
    await tx.guardian.updateMany({
      where: { email: { equals: email, mode: 'insensitive' } },
      data: { newsletter: false },
    });
    await recordAudit(
      {
        actor: { userId: null, label: email, type: 'PUBLIC' },
        action: 'UPDATE',
        entityType: 'NewsletterSubscriber',
        entityId: subscriber.id,
        entityLabel: 'Unsubscribed',
      },
      tx,
    );
  });
  return { email };
};

export const wantsNewsletter = async (guardianId: string) =>
  (await db.guardian.findUnique({ where: { id: guardianId }, select: { newsletter: true } }))
    ?.newsletter ?? false;

/** Everyone the next issue goes to, once each. */
export const newsletterRecipients = async () => {
  const [subscribers, parents, out] = await Promise.all([
    db.newsletterSubscriber.findMany({ where: { status: 'ACTIVE' }, select: { email: true } }),
    db.guardian.findMany({
      where: { status: 'ACTIVE', newsletter: true },
      select: { email: true },
    }),
    db.newsletterSubscriber.findMany({
      where: { status: 'UNSUBSCRIBED' },
      select: { email: true },
    }),
  ]);
  const blocked = new Set(out.map((row) => row.email.toLowerCase()));
  const all = new Set<string>();
  for (const row of [...subscribers, ...parents]) {
    const email = row.email.toLowerCase();
    if (!blocked.has(email)) all.add(email);
  }
  return { emails: [...all].sort(), subscribers: subscribers.length, parents: parents.length };
};

// ── Staff ───────────────────────────────────────────────────────────────────

export const listIssues = async (actor: ServiceActor) => {
  assertCan(actor, 'newsletter.manage');
  const [issues, audience] = await Promise.all([
    db.newsletterIssue.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }),
    newsletterRecipients(),
  ]);
  return {
    issues,
    audience: {
      total: audience.emails.length,
      subscribers: audience.subscribers,
      parents: audience.parents,
    },
  };
};

/** Published posts staff can choose from, newest first. */
export const choosablePosts = async (actor: ServiceActor) => {
  assertCan(actor, 'newsletter.manage');
  return db.newsPost.findMany({
    where: { status: 'PUBLISHED', deletedAt: null, publishedAt: { not: null } },
    orderBy: { publishedAt: 'desc' },
    take: 30,
    select: { id: true, title: true, publishedAt: true },
  });
};

export const getIssue = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'newsletter.manage');
  const issue = await db.newsletterIssue.findUnique({ where: { id } });
  if (!issue) throw new NotFoundError('Newsletter');
  return issue;
};

export const saveIssue = async (actor: ServiceActor, id: string | null, input: unknown) => {
  assertCan(actor, 'newsletter.manage');
  const data = parseWith(issueSchema, input);
  return db.$transaction(async (tx) => {
    if (id) {
      const existing = await tx.newsletterIssue.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('Newsletter');
      if (existing.status !== 'DRAFT') {
        throw new PreconditionFailedError(
          'This newsletter has been sent, so it can no longer change.',
        );
      }
    }
    const issue = id
      ? await tx.newsletterIssue.update({ where: { id }, data })
      : await tx.newsletterIssue.create({
          data: { ...data, createdById: auditActorFor(actor).userId },
        });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: id ? 'UPDATE' : 'CREATE',
        entityType: 'NewsletterIssue',
        entityId: issue.id,
        entityLabel: issue.subject,
        after: { posts: data.postIds.length },
        ...auditContextFor(actor),
      },
      tx,
    );
    return issue;
  });
};

export const deleteIssue = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'newsletter.manage');
  await db.$transaction(async (tx) => {
    const issue = await tx.newsletterIssue.findUnique({ where: { id } });
    if (!issue) throw new NotFoundError('Newsletter');
    if (issue.status !== 'DRAFT')
      throw new PreconditionFailedError('A sent newsletter stays on record.');
    await tx.newsletterIssue.delete({ where: { id } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'NewsletterIssue',
        entityId: id,
        entityLabel: issue.subject,
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

/** The email for one recipient (their own unsubscribe link). */
export const renderIssue = async (
  issue: { subject: string; intro: string; postIds: string[] },
  email: string,
) => {
  const [school, rows] = await Promise.all([
    getSchoolProfile(),
    db.newsPost.findMany({
      where: { id: { in: issue.postIds }, status: 'PUBLISHED', deletedAt: null },
      select: { id: true, slug: true, title: true, excerpt: true, publishedAt: true },
    }),
  ]);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const posts = issue.postIds
    .map((postId) => byId.get(postId))
    .filter((row): row is NonNullable<typeof row> => Boolean(row))
    .map((row) => ({
      title: row.title,
      excerpt: row.excerpt,
      url: appUrl(`/news/${row.slug}`),
      date: formatDate(row.publishedAt),
    }));
  return newsletterEmail(school.schoolName, {
    subject: issue.subject,
    intro: issue.intro,
    posts,
    unsubscribeUrl: newsletterLink(email, 'unsubscribe'),
  });
};

export const sendTestIssue = async (actor: ServiceActor, id: string) => {
  const issue = await getIssue(actor, id);
  const email = actor.label;
  await sendMailOrThrow({ to: email, ...(await renderIssue(issue, email)) });
  return { to: email };
};

/** Each request stops after this long; pressing Send again carries on. */
const SEND_BUDGET_MS = 240_000;
const BATCH = 8;

/**
 * Sends (or carries on sending) an issue. Every email is recorded, so an
 * interrupted run resumes without sending anyone the same issue twice.
 */
export const sendIssue = async (actor: ServiceActor, id: string, now = Date.now) => {
  assertCan(actor, 'newsletter.manage');
  const started = now();
  const issue = await db.newsletterIssue.findUnique({ where: { id } });
  if (!issue) throw new NotFoundError('Newsletter');
  if (issue.status === 'SENT')
    throw new PreconditionFailedError('This newsletter has already been sent.');
  if (issue.postIds.length === 0 && issue.intro.trim().length < 20) {
    throw new PreconditionFailedError('Add an introduction or some news before sending.');
  }

  const { emails } = await newsletterRecipients();
  const done = new Set(
    (await db.newsletterDelivery.findMany({ where: { issueId: id }, select: { email: true } })).map(
      (row) => row.email,
    ),
  );
  const pending = emails.filter((email) => !done.has(email));
  if (issue.status === 'DRAFT') {
    await db.newsletterIssue.update({
      where: { id },
      data: {
        status: 'SENDING',
        startedAt: new Date(),
        recipientCount: emails.length,
        sentById: auditActorFor(actor).userId,
      },
    });
    await recordAudit({
      actor: auditActorFor(actor),
      action: 'SENT',
      entityType: 'NewsletterIssue',
      entityId: id,
      entityLabel: issue.subject,
      after: { recipients: emails.length },
      ...auditContextFor(actor),
    });
  }

  let index = 0;
  for (; index < pending.length; index += BATCH) {
    if (now() - started > SEND_BUDGET_MS) break;
    const batch = pending.slice(index, index + BATCH);
    const results = await Promise.all(
      batch.map(async (email) => {
        try {
          await sendMailOrThrow({ to: email, ...(await renderIssue(issue, email)) });
          return { issueId: id, email, status: 'SENT' };
        } catch (error) {
          return {
            issueId: id,
            email,
            status: 'FAILED',
            error: (error instanceof Error ? error.message : String(error)).slice(0, 300),
          };
        }
      }),
    );
    await db.newsletterDelivery.createMany({ data: results, skipDuplicates: true });
  }

  const [sent, failed] = await Promise.all([
    db.newsletterDelivery.count({ where: { issueId: id, status: 'SENT' } }),
    db.newsletterDelivery.count({ where: { issueId: id, status: 'FAILED' } }),
  ]);
  const remaining = Math.max(0, pending.length - index);
  await db.newsletterIssue.update({
    where: { id },
    data: {
      sentCount: sent,
      failedCount: failed,
      ...(remaining === 0 ? { status: 'SENT', sentAt: new Date() } : {}),
    },
  });
  return { sent, failed, remaining, done: remaining === 0 };
};
