import 'server-only';

import { randomInt } from 'node:crypto';

import { recordAudit } from '@/lib/audit';
import { keyedHash } from '@/lib/auth/secret-box';
import { safeEqual } from '@/lib/auth/tokens';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { ordinal } from '@/lib/grading';
import { TERM_LABEL } from '@/lib/labels';
import { logger } from '@/lib/logger';
import { genericEmail, mailDelivers, sendMailOrThrow } from '@/lib/mailer';
import { formatNaira } from '@/lib/money';
import { maskEmail, toE164 } from '@/lib/phone';
import { consumeRateLimit } from '@/lib/rate-limit';
import { PERIODS, SCHOOL_DAYS } from '@/lib/timetable';
import { formatDate } from '@/lib/utils';
import { UserStatus } from '@/generated/prisma/enums';

import { getCurrentTerm } from '../academic-service';
import { attendanceSummary } from '../attendance-service';
import { listHomeworkForClass } from '../homework-service';
import { resultAccessFor } from '../result-pin-service';
import { getReportCard, listPublishedTermsForStudent } from '../result-service';
import { getSchoolProfile } from '../settings-service';
import { getTimetable } from '../timetable-service';

import { siteUrl } from './knowledge';

/**
 * What the bot may tell a parent about their own child, and how it makes sure
 * they are that parent. Two proofs, every time a chat is connected:
 *
 *  1. WhatsApp itself says which number the message came from, and that
 *     number must be the one on a parent account linked to the child.
 *  2. A one-time code, emailed to that parent account or shown in the parent
 *     portal after signing in. It never travels over WhatsApp itself, so a
 *     borrowed phone or a taken-over number is not enough.
 *
 * A connection lasts 30 days and is checked again before every answer: a
 * changed number, an archived account or an unlinked child ends it at once.
 * Health notes, addresses and dates of birth are never sent.
 */

const LINK_DAYS = 30;
export const CODE_MINUTES = 15;
const CODE_PURPOSE = 'whatsapp-link-code';

const hashCode = (guardianId: string, code: string) =>
  keyedHash(`${guardianId}:${code}`, serverEnv.AUTH_SECRET, CODE_PURPOSE);

const auditActor = (email: string) => ({ userId: null, label: email, type: 'PARENT' as const });

export type ChatIdentity = {
  id: string;
  phone: string | null;
  guardianId: string | null;
  linkedUntil: Date | null;
};

export type LinkedParent = {
  id: string;
  firstName: string;
  children: {
    id: string;
    firstName: string;
    lastName: string;
    classId: string | null;
    className: string | null;
  }[];
};

const usable = { deletedAt: null, status: { not: UserStatus.SUSPENDED } } as const;

/** The parent this chat is connected to, re-checked now; null when it is not. */
export const linkedParent = async (chat: ChatIdentity): Promise<LinkedParent | null> => {
  if (!chat.guardianId || !chat.linkedUntil || chat.linkedUntil <= new Date() || !chat.phone)
    return null;
  const guardian = await db.guardian.findFirst({
    where: { id: chat.guardianId, ...usable },
    select: {
      id: true,
      firstName: true,
      phone: true,
      children: {
        where: { student: { deletedAt: null, status: 'ACTIVE' } },
        orderBy: { student: { dateOfBirth: 'asc' } },
        select: {
          student: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              classId: true,
              class: { select: { name: true } },
            },
          },
        },
      },
    },
  });
  if (!guardian || toE164(guardian.phone) !== chat.phone) return null;
  return {
    id: guardian.id,
    firstName: guardian.firstName,
    children: guardian.children.map(({ student }) => ({
      id: student.id,
      firstName: student.firstName,
      lastName: student.lastName,
      classId: student.classId,
      className: student.class?.name ?? null,
    })),
  };
};

/** Parent accounts whose number this is. Numbers are stored as people typed them. */
export const parentsByPhone = async (phone: string) => {
  const tail = phone.slice(-9);
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM guardians
    WHERE "deletedAt" IS NULL
      AND "phone" IS NOT NULL
      AND regexp_replace("phone", '\\D', '', 'g') LIKE ${`%${tail}`}
    LIMIT 20
  `;
  if (rows.length === 0) return [];
  const guardians = await db.guardian.findMany({
    where: { id: { in: rows.map((row) => row.id) }, ...usable },
    select: { id: true, email: true, firstName: true, phone: true },
  });
  return guardians.filter((guardian) => toE164(guardian.phone) === phone).slice(0, 4);
};

/** The emailed and the portal code are separate, so asking for one never spoils the other. */
const issueCode = async (guardianId: string, channel: 'email' | 'portal'): Promise<string> => {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const data = {
    codeHash: hashCode(guardianId, code),
    expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000),
    createdAt: new Date(),
  };
  await db.whatsAppLinkCode.upsert({
    where: { guardianId_channel: { guardianId, channel } },
    create: { guardianId, channel, ...data },
    update: data,
  });
  return code;
};

/** Shown to a signed-in parent under My account, as another way to get a code. */
export const createPortalCode = async (guardian: { id: string; email: string }) => {
  const code = await issueCode(guardian.id, 'portal');
  await recordAudit({
    actor: auditActor(guardian.email),
    action: 'CREATE',
    entityType: 'WhatsAppLinkCode',
    entityId: guardian.id,
    entityLabel: guardian.email,
  });
  return { code, minutes: CODE_MINUTES };
};

export type CodeRequest =
  | { outcome: 'unknown-number' }
  | { outcome: 'emailed'; to: string[] }
  | { outcome: 'portal' }
  | { outcome: 'wait' };

/** Starts proving who a chat belongs to. */
export const requestCode = async (phone: string): Promise<CodeRequest> => {
  const parents = await parentsByPhone(phone);
  if (parents.length === 0) return { outcome: 'unknown-number' };
  if (!mailDelivers()) return { outcome: 'portal' };
  const limit = await consumeRateLimit('whatsapp-code-send', phone);
  if (!limit.allowed) return { outcome: 'wait' };
  const school = await getSchoolProfile();
  const sent: string[] = [];
  for (const parent of parents) {
    const code = await issueCode(parent.id, 'email');
    try {
      await sendMailOrThrow({
        to: parent.email,
        ...genericEmail(school.schoolName, `Your WhatsApp code: ${code}`, [
          `Dear ${parent.firstName},`,
          `Someone is connecting this number on WhatsApp to your parent account at ${school.schoolName}: ${phone.slice(0, 4)}…${phone.slice(-4)}.`,
          `If it is you, type this code in the chat: ${code}. It works once and expires in ${CODE_MINUTES} minutes.`,
          'Never give this code to anyone, including a person who says they are from the school. If it was not you, ignore this email and nothing is shared.',
        ]),
      });
      sent.push(maskEmail(parent.email));
    } catch (error) {
      logger.error('Could not email a WhatsApp code', { error });
    }
  }
  return sent.length > 0 ? { outcome: 'emailed', to: sent } : { outcome: 'portal' };
};

export type CodeCheck = 'linked' | 'wrong' | 'too-many';

/** Checks a typed code against every parent account with this number. */
export const checkCode = async (
  chat: { id: string; phone: string },
  code: string,
): Promise<CodeCheck> => {
  // Counted before the check and per number, so a code cannot be guessed.
  const limit = await consumeRateLimit('whatsapp-code', chat.phone);
  if (!limit.allowed) return 'too-many';
  const parents = await parentsByPhone(chat.phone);
  for (const parent of parents) {
    const live = await db.whatsAppLinkCode.findMany({
      where: { guardianId: parent.id, expiresAt: { gt: new Date() } },
    });
    const given = hashCode(parent.id, code);
    const row = live.find((entry) => safeEqual(entry.codeHash, given));
    if (!row) continue;
    const linked = await db.$transaction(async (tx) => {
      // Spent in the same step as it is used, so it works exactly once.
      const spent = await tx.whatsAppLinkCode.deleteMany({
        where: { guardianId: parent.id, codeHash: row.codeHash },
      });
      if (spent.count === 0) return false;
      await tx.whatsAppLinkCode.deleteMany({ where: { guardianId: parent.id } });
      await tx.whatsAppChat.update({
        where: { id: chat.id },
        data: {
          guardianId: parent.id,
          linkedUntil: new Date(Date.now() + LINK_DAYS * 86_400_000),
        },
      });
      await recordAudit(
        {
          actor: auditActor(parent.email),
          action: 'LINKED',
          entityType: 'WhatsAppChat',
          entityId: chat.id,
          entityLabel: parent.email,
          after: { days: LINK_DAYS },
        },
        tx,
      );
      return true;
    });
    if (linked) return 'linked';
  }
  return 'wrong';
};

/** Ends the connection. Asked for by the parent, in the chat or in the portal. */
export const unlinkParent = async (guardianId: string, by: string, chatId?: string) => {
  const ended = await db.whatsAppChat.updateMany({
    where: { guardianId, ...(chatId ? { id: chatId } : {}) },
    data: { guardianId: null, linkedUntil: null },
  });
  if (ended.count > 0) {
    await recordAudit({
      actor: auditActor(by),
      action: 'UNLINKED',
      entityType: 'WhatsAppChat',
      entityId: chatId ?? guardianId,
      entityLabel: by,
    });
  }
  return ended.count;
};

/** For the parent portal: is WhatsApp connected, and until when? */
export const whatsAppLinkFor = async (guardianId: string) =>
  db.whatsAppChat.findFirst({
    where: { guardianId, linkedUntil: { gt: new Date() } },
    orderBy: { linkedUntil: 'desc' },
    select: { phone: true, linkedUntil: true },
  });

// ── Answers about a child ───────────────────────────────────────────────────

type Child = LinkedParent['children'][number];

export const balanceFor = async (child: Child): Promise<string> => {
  const invoices = await db.invoice.findMany({
    where: { studentId: child.id, status: { not: 'VOID' } },
    orderBy: { createdAt: 'desc' },
    take: 6,
    select: {
      number: true,
      totalKobo: true,
      paidKobo: true,
      dueDate: true,
      term: { select: { name: true, session: { select: { name: true } } } },
    },
  });
  if (invoices.length === 0) return `No invoice has been issued for ${child.firstName} yet.`;
  const owed = invoices.reduce((sum, item) => sum + Math.max(0, item.totalKobo - item.paidKobo), 0);
  return [
    `*Fees for ${child.firstName}*`,
    owed > 0 ? `Outstanding: *${formatNaira(owed)}*` : 'Nothing is outstanding. Thank you.',
    '',
    ...invoices.map((item) => {
      const left = item.totalKobo - item.paidKobo;
      return `• ${TERM_LABEL[item.term.name]}, ${item.term.session.name}: ${formatNaira(item.totalKobo)}, ${
        left > 0
          ? `${formatNaira(item.paidKobo)} paid, ${formatNaira(left)} left (due ${formatDate(item.dueDate)})`
          : 'paid in full'
      }`;
    }),
    '',
    `Pay or see receipts: ${siteUrl(`/parent/children/${child.id}/fees`)}`,
  ].join('\n');
};

export const attendanceFor = async (child: Child): Promise<string> => {
  const term = await getCurrentTerm();
  if (!term) return 'No term is set up yet.';
  const [summary, recent] = await Promise.all([
    attendanceSummary(child.id, term.startsOn, term.endsOn),
    db.attendanceRecord.findMany({
      where: { studentId: child.id, status: { in: ['ABSENT', 'LATE'] } },
      orderBy: { date: 'desc' },
      take: 5,
      select: { date: true, status: true },
    }),
  ]);
  if (summary.days === 0)
    return `The register has not been taken for ${child.firstName} this term.`;
  return [
    `*Attendance for ${child.firstName}*`,
    `${TERM_LABEL[term.name]}, ${term.session.name}`,
    `Present ${summary.present + summary.late} of ${summary.days} school days (${summary.rate ?? 0}%).`,
    `Late: ${summary.late}. Absent: ${summary.absent}. Excused: ${summary.excused}.`,
    ...(recent.length > 0
      ? [
          '',
          'Most recent:',
          ...recent.map(
            (record) =>
              `• ${formatDate(record.date)}: ${record.status === 'LATE' ? 'late' : 'absent'}`,
          ),
        ]
      : []),
  ].join('\n');
};

export const homeworkFor = async (child: Child): Promise<string> => {
  const items = await listHomeworkForClass(child.classId);
  if (items.length === 0) return `No homework is due for ${child.firstName} at the moment.`;
  return [
    `*Homework for ${child.firstName}*`,
    ...items
      .slice(0, 8)
      .map((item) => `• ${item.subject.name}: ${item.title} (due ${formatDate(item.dueAt)})`),
    ...(items.length > 8 ? [`…and ${items.length - 8} more.`] : []),
    '',
    `Details: ${siteUrl(`/parent/children/${child.id}`)}`,
  ].join('\n');
};

/** Today's lessons, or the next school day's once school is over. */
export const timetableFor = async (child: Child, now = new Date()): Promise<string> => {
  if (!child.classId) return `${child.firstName} has not been placed in a class yet.`;
  const cells = await getTimetable(child.classId);
  if (cells.length === 0)
    return `The timetable for ${child.className ?? 'the class'} is not ready yet.`;
  // Wall-clock time in Lagos (UTC+1 all year).
  const lagos = new Date(now.getTime() + 60 * 60 * 1000);
  const minutes = lagos.getUTCHours() * 60 + lagos.getUTCMinutes();
  const over = minutes >= 15 * 60;
  let day = lagos.getUTCDay() + (over ? 1 : 0);
  if (day === 0 || day > 5) day = 1;
  const name = SCHOOL_DAYS.find(([number]) => number === day)?.[1] ?? 'Monday';
  const lines = PERIODS.flatMap((period) => {
    const cell = cells.find((entry) => entry.dayOfWeek === day && entry.period === period.period);
    const what = cell?.subjectName ?? cell?.label;
    return what ? [`${period.starts} ${what}${cell?.room ? ` (${cell.room})` : ''}`] : [];
  });
  return [
    `*${name}: ${child.className ?? child.firstName}*`,
    ...(lines.length > 0 ? lines : ['No lessons are set for this day.']),
    '',
    `Whole week: ${siteUrl(`/parent/children/${child.id}/timetable`)}`,
  ].join('\n');
};

export const resultTermsFor = async (child: Child) =>
  (await listPublishedTermsForStudent(child.id)).slice(0, 9);

/** One term's report card, if the school has released it and, where PINs are used, it is open. */
export const resultFor = async (child: Child, termId: string): Promise<string> => {
  const term = (await resultTermsFor(child)).find((entry) => entry.termId === termId);
  if (!term) return 'That result has not been released.';
  const access = await resultAccessFor(child.id, termId);
  const link = siteUrl(`/parent/results/${child.id}/${termId}`);
  if (!access.open) {
    return [
      `${child.firstName}'s ${term.label} report card needs a result PIN.`,
      access.settings.priceNaira > 0
        ? `A PIN costs ${formatNaira(access.settings.priceNaira * 100)}.`
        : 'Ask the school office for one.',
      access.settings.freeWithFullFees ? 'It is free once the term’s fees are paid in full.' : '',
      link,
    ]
      .filter(Boolean)
      .join('\n');
  }
  const report = await getReportCard(child.id, termId, { requirePublished: true });
  return [
    `*${report.student.name}*`,
    `${report.className}, ${report.termLabel}`,
    '',
    ...report.subjects.map(
      (subject) =>
        `${subject.name}: ${subject.total ?? 'not complete'}${subject.grade ? ` (${subject.grade})` : ''}`,
    ),
    '',
    ...(report.average === null ? [] : [`Average: *${report.average}*`]),
    ...(report.position === null
      ? []
      : [`Position: ${ordinal(report.position)} of ${report.classSize}`]),
    `Credits: ${report.credits}`,
    '',
    `Full report card with remarks: ${link}`,
  ].join('\n');
};
