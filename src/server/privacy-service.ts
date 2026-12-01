import 'server-only';

import { recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { assertCan } from '@/lib/rbac/guard';

import { getOperations } from './operations-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Data retention under the Nigeria Data Protection Act 2023 (recommendation 15).
 *
 * Applications that never led to enrolment are anonymised once they are older
 * than the retention period: names, contacts, address, medical notes and
 * reviewer notes are wiped, while the level, stream, status, source and
 * dates stay, so admissions statistics remain true. Contact-form messages
 * older than their period are deleted outright. Expired sessions, old sign-in
 * attempts and spent rate-limit counters are cleared at the same time.
 */

const monthsAgo = (months: number, from = new Date()) => {
  const date = new Date(from);
  date.setUTCMonth(date.getUTCMonth() - months);
  return date;
};

const SIGN_IN_HISTORY_DAYS = 180;
const SESSION_GRACE_DAYS = 30;

const retentionWindows = async (now = new Date()) => {
  const ops = await getOperations();
  return {
    ops,
    applicationCutoff: monthsAgo(ops.applicationRetentionMonths, now),
    messageCutoff: monthsAgo(ops.messageRetentionMonths, now),
    loginCutoff: new Date(now.getTime() - SIGN_IN_HISTORY_DAYS * 86_400_000),
    sessionCutoff: new Date(now.getTime() - SESSION_GRACE_DAYS * 86_400_000),
  };
};

const staleApplicationsWhere = (cutoff: Date) => ({
  anonymisedAt: null,
  student: null,
  createdAt: { lt: cutoff },
});

/** Job applications from candidates who were not offered the post. */
const staleJobApplicationsWhere = (cutoff: Date) => ({
  createdAt: { lt: cutoff },
  status: { not: 'OFFERED' as const },
});

/** Alumni sign-ups that were never approved. */
const staleAlumniWhere = (cutoff: Date) => ({
  createdAt: { lt: cutoff },
  status: { in: ['PENDING' as const, 'REJECTED' as const] },
});

/** WhatsApp conversations that have gone quiet, and staff practice chats after a week. */
const staleChatsWhere = (cutoff: Date, now: Date) => ({
  OR: [
    { lastMessageAt: { lt: cutoff } },
    { simulated: true, lastMessageAt: { lt: new Date(now.getTime() - 7 * 86_400_000) } },
  ],
});

export type RetentionPreview = {
  applications: number;
  messages: number;
  whatsAppChats: number;
  jobApplications: number;
  alumni: number;
  applicationCutoff: Date;
  messageCutoff: Date;
  applicationRetentionMonths: number;
  messageRetentionMonths: number;
};

export const previewRetention = async (actor: ServiceActor): Promise<RetentionPreview> => {
  assertCan(actor, 'privacy.manage');
  const { ops, applicationCutoff, messageCutoff } = await retentionWindows();
  const [applications, messages, whatsAppChats, jobApplications, alumni] = await Promise.all([
    db.application.count({ where: staleApplicationsWhere(applicationCutoff) }),
    db.contactMessage.count({ where: { createdAt: { lt: messageCutoff } } }),
    db.whatsAppChat.count({ where: { simulated: false, lastMessageAt: { lt: messageCutoff } } }),
    db.jobApplication.count({ where: staleJobApplicationsWhere(applicationCutoff) }),
    db.alumniProfile.count({ where: staleAlumniWhere(messageCutoff) }),
  ]);
  return {
    applications,
    messages,
    whatsAppChats,
    jobApplications,
    alumni,
    applicationCutoff,
    messageCutoff,
    applicationRetentionMonths: ops.applicationRetentionMonths,
    messageRetentionMonths: ops.messageRetentionMonths,
  };
};

export type RetentionResult = {
  applicationsAnonymised: number;
  messagesDeleted: number;
  whatsAppChatsDeleted: number;
  jobApplicationsDeleted: number;
  alumniDeleted: number;
  sessionsDeleted: number;
  loginAttemptsDeleted: number;
  countersDeleted: number;
};

/**
 * Runs the clean-up. The scheduled job calls it with the system actor; staff
 * holding privacy.manage can run it from the Privacy page.
 */
export const runRetention = async (
  actor: ServiceActor,
  { now = new Date(), scheduled = false }: { now?: Date; scheduled?: boolean } = {},
): Promise<RetentionResult> => {
  if (!scheduled) assertCan(actor, 'privacy.manage');
  const { applicationCutoff, messageCutoff, loginCutoff, sessionCutoff } =
    await retentionWindows(now);

  return db.$transaction(async (tx) => {
    const stale = await tx.application.findMany({
      where: staleApplicationsWhere(applicationCutoff),
      select: { id: true, dateOfBirth: true },
      take: 5000,
    });
    for (const application of stale) {
      // Keep the birth year for age statistics; drop the day and month.
      const birthYear = application.dateOfBirth.getUTCFullYear();
      await tx.application.update({
        where: { id: application.id },
        data: {
          firstName: 'Removed',
          middleName: null,
          lastName: 'Removed',
          dateOfBirth: new Date(Date.UTC(birthYear, 0, 1)),
          previousSchool: 'Removed',
          lastClassCompleted: null,
          guardianName: 'Removed',
          guardianRelationship: 'Removed',
          guardianPhone: 'Removed',
          guardianEmail: `removed+${application.id}@invalid.example`,
          address: 'Removed',
          stateOfOrigin: null,
          medicalNotes: null,
          reviewerNotes: null,
          ipAddress: null,
          anonymisedAt: now,
        },
      });
    }
    if (stale.length > 0) {
      await tx.applicationEvent.updateMany({
        where: { applicationId: { in: stale.map((row) => row.id) } },
        data: { note: null },
      });
      await tx.storedFile.deleteMany({
        where: { ownerType: 'Application', ownerId: { in: stale.map((row) => row.id) } },
      });
    }

    const messages = await tx.contactMessage.deleteMany({
      where: { createdAt: { lt: messageCutoff } },
    });
    const chats = await tx.whatsAppChat.deleteMany({ where: staleChatsWhere(messageCutoff, now) });
    await tx.whatsAppLinkCode.deleteMany({ where: { expiresAt: { lt: now } } });
    // Unsuccessful job applications go with their CVs; safeguarding records are never removed.
    const oldJobs = await tx.jobApplication.findMany({
      where: staleJobApplicationsWhere(applicationCutoff),
      select: { id: true },
      take: 5000,
    });
    if (oldJobs.length > 0) {
      const ids = oldJobs.map((row) => row.id);
      await tx.storedFile.deleteMany({
        where: { ownerType: 'JobApplication', ownerId: { in: ids } },
      });
      await tx.jobApplication.deleteMany({ where: { id: { in: ids } } });
    }
    const alumni = await tx.alumniProfile.deleteMany({ where: staleAlumniWhere(messageCutoff) });
    const sessions = await tx.session.deleteMany({
      where: {
        OR: [{ absoluteExpiresAt: { lt: sessionCutoff } }, { revokedAt: { lt: sessionCutoff } }],
      },
    });
    const attempts = await tx.loginAttempt.deleteMany({
      where: { createdAt: { lt: loginCutoff } },
    });
    const counters = await tx.rateLimitCounter.deleteMany({ where: { expiresAt: { lt: now } } });
    await tx.mfaChallenge.deleteMany({ where: { expiresAt: { lt: now } } });

    const result: RetentionResult = {
      applicationsAnonymised: stale.length,
      messagesDeleted: messages.count,
      whatsAppChatsDeleted: chats.count,
      jobApplicationsDeleted: oldJobs.length,
      alumniDeleted: alumni.count,
      sessionsDeleted: sessions.count,
      loginAttemptsDeleted: attempts.count,
      countersDeleted: counters.count,
    };
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'RETENTION_RUN',
        entityType: 'Retention',
        entityLabel: scheduled ? 'Scheduled clean-up' : 'Manual clean-up',
        after: result,
        ...auditContextFor(actor),
      },
      tx,
    );
    return result;
  });
};

export const lastRetentionRun = async () =>
  db.auditLog.findFirst({
    where: { action: 'RETENTION_RUN' },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true, after: true, actorLabel: true, entityLabel: true },
  });
