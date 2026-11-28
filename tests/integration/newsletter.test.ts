import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ForbiddenError, PreconditionFailedError, ValidationError } from '@/lib/api/errors';
import { db } from '@/lib/db';
import {
  confirmSubscription,
  newsletterRecipients,
  saveIssue,
  sendIssue,
  subscribe,
  unsubscribe,
} from '@/server/newsletter-service';

import { createStaff, resetDatabase } from './helpers';

const mail: { to: string; subject: string; text: string; html?: string }[] = [];
vi.mock('@/lib/mailer', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/mailer')>();
  const capture = async (message: { to: string; subject: string; text: string; html?: string }) => {
    mail.push(message);
    return 'smtp' as const;
  };
  return { ...original, sendMail: capture, sendMailOrThrow: capture };
});

const client = { ipAddress: '198.51.100.40', userAgent: 'vitest', requestId: 'r' };

/** The e= and t= of the last link emailed to an address. */
const linkFrom = (to: string, kind: 'confirm' | 'unsubscribe') => {
  const message = [...mail].reverse().find((m) => m.to === to);
  const match = message?.text.match(
    new RegExp(`/newsletter/${kind}\\?e=([A-Za-z0-9_-]+)&t=([0-9a-f]{32})`),
  );
  if (!match) throw new Error(`no ${kind} link for ${to}`);
  return { e: match[1], t: match[2] };
};

const parent = (email: string, newsletter = true) =>
  db.guardian.create({
    data: {
      email,
      firstName: 'Parent',
      lastName: email.split('@')[0] ?? 'x',
      status: 'ACTIVE',
      newsletter,
    },
  });

const post = (title: string) =>
  db.newsPost.create({
    data: {
      slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      title,
      excerpt: `${title}: what happened this term.`,
      body: 'Body text.',
      status: 'PUBLISHED',
      publishedAt: new Date('2026-11-20T10:00:00Z'),
    },
  });

describe('newsletter', () => {
  beforeEach(async () => {
    mail.length = 0;
    await resetDatabase();
  });

  it('needs the subscriber to confirm, and a valid signed link', async () => {
    await subscribe({ email: 'Fan@Example.com', name: 'A fan' }, client);
    expect((await db.newsletterSubscriber.findFirstOrThrow()).status).toBe('PENDING');
    expect((await newsletterRecipients()).emails).toEqual([]);

    const link = linkFrom('fan@example.com', 'confirm');
    await expect(confirmSubscription({ ...link, t: '0'.repeat(32) })).rejects.toBeInstanceOf(
      ValidationError,
    );
    // A confirm link cannot be used to unsubscribe, and the other way round.
    await expect(unsubscribe(link)).rejects.toBeInstanceOf(ValidationError);
    await confirmSubscription(link);
    expect((await newsletterRecipients()).emails).toEqual(['fan@example.com']);
  });

  it('goes to opted-in parents and confirmed subscribers once each, never to those who left', async () => {
    await parent('mum@example.com');
    await parent('quiet@example.com', false);
    await parent('both@example.com');
    await db.newsletterSubscriber.createMany({
      data: [
        { email: 'both@example.com', status: 'ACTIVE' },
        { email: 'gone@example.com', status: 'UNSUBSCRIBED' },
      ],
    });
    expect((await newsletterRecipients()).emails).toEqual(['both@example.com', 'mum@example.com']);
  });

  it('sends each person the issue once, resumes after a stop, and honours unsubscribe links', async () => {
    const { actor } = await createStaff('communications');
    const first = await post('Science fair winners');
    for (let n = 1; n <= 10; n += 1)
      await parent(`parent${String(n).padStart(2, '0')}@example.com`);
    const issue = await saveIssue(actor, null, {
      subject: 'News from the first term',
      intro: 'Dear parents,\n\nHere is our news from this term, with thanks for your support.',
      postIds: [first.id],
    });

    // A clock that runs out after the first batch of eight.
    let calls = 0;
    const clock = () => (calls++ < 2 ? 0 : 10_000_000);
    const partial = await sendIssue(actor, issue.id, clock);
    expect(partial).toMatchObject({ sent: 8, remaining: 2, done: false });
    expect((await db.newsletterIssue.findUniqueOrThrow({ where: { id: issue.id } })).status).toBe(
      'SENDING',
    );

    const rest = await sendIssue(actor, issue.id);
    expect(rest).toMatchObject({ sent: 10, remaining: 0, done: true });
    expect(mail.filter((m) => m.subject === 'News from the first term')).toHaveLength(10);
    await expect(sendIssue(actor, issue.id)).rejects.toBeInstanceOf(PreconditionFailedError);

    const sample = mail.find((m) => m.to === 'parent01@example.com');
    expect(sample?.html).toContain('Science fair winners');
    expect(sample?.text).toContain('/news/science-fair-winners');

    await unsubscribe(linkFrom('parent01@example.com', 'unsubscribe'));
    expect(
      (await db.guardian.findFirstOrThrow({ where: { email: 'parent01@example.com' } })).newsletter,
    ).toBe(false);
    expect((await newsletterRecipients()).emails).not.toContain('parent01@example.com');
    await expect(
      saveIssue(actor, issue.id, {
        subject: 'Changed after sending',
        intro: 'x'.repeat(30),
        postIds: [],
      }),
    ).rejects.toBeInstanceOf(PreconditionFailedError);

    const { actor: teacher } = await createStaff('teacher');
    await expect(sendIssue(teacher, issue.id)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
