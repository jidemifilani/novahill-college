import 'server-only';

import { NotFoundError } from '@/lib/api/errors';
import { recordAudit } from '@/lib/audit';
import { dumpTables, encodeBackup } from '@/lib/backup/engine';
import { db } from '@/lib/db';
import { TERM_LABEL } from '@/lib/labels';
import { enforceRateLimit } from '@/lib/rate-limit';
import { assertCan } from '@/lib/rbac/guard';
import type { BackupKind } from '@/generated/prisma/enums';

import { alertSecurityEvent } from './security-alerts';
import { getSchoolProfile } from './settings-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Backups of the school's records: every student, class, result, payment,
 * file and page, as one gzipped JSON file. They are made
 *
 *  - weekly (the first nightly run of each ISO week),
 *  - at the end of each term and each session (the night after it ends),
 *  - and whenever an administrator asks.
 *
 * Copies live in the database (so the dashboard can list and download them)
 * and should also be downloaded and kept off-site: a backup inside the
 * database it protects does not survive losing that database.
 */

/** How many of each kind to keep. Session backups are kept for good. */
export const RETENTION: Record<BackupKind, number | null> = {
  WEEKLY: 8,
  TERMLY: 9,
  SESSION: null,
  MANUAL: 10,
};

/** Only terms and sessions that ended this recently get an automatic backup. */
const CATCH_UP_DAYS = 21;

export const KIND_LABEL: Record<BackupKind, string> = {
  WEEKLY: 'Weekly',
  TERMLY: 'End of term',
  SESSION: 'End of session',
  MANUAL: 'On demand',
};

/** 2026-W48: the ISO week a date falls in (weeks start on Monday). */
export const isoWeekKey = (date: Date) => {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(day.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((day.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
};

const fileNameFor = (kind: BackupKind, at: Date) =>
  `novahill-backup-${at.toISOString().slice(0, 16).replace(/[:T]/g, '-')}-${kind.toLowerCase()}.json.gz`;

const prune = async (kind: BackupKind) => {
  const keep = RETENTION[kind];
  if (keep === null) return 0;
  const old = await db.backup.findMany({
    where: { kind },
    orderBy: { createdAt: 'desc' },
    skip: keep,
    select: { id: true },
  });
  if (old.length === 0) return 0;
  const { count } = await db.backup.deleteMany({ where: { id: { in: old.map((row) => row.id) } } });
  return count;
};

/** Makes one backup. Returns null if this period already has one. */
const makeBackup = async (input: {
  kind: BackupKind;
  label: string;
  periodKey: string | null;
  createdById: string | null;
  now: Date;
}) => {
  if (input.periodKey) {
    const existing = await db.backup.findUnique({
      where: { kind_periodKey: { kind: input.kind, periodKey: input.periodKey } },
      select: { id: true },
    });
    if (existing) return null;
  }
  const school = await getSchoolProfile();
  // One consistent moment across every table.
  const dump = await db.$transaction((tx) => dumpTables(tx), {
    isolationLevel: 'RepeatableRead',
    timeout: 300_000,
    maxWait: 30_000,
  });
  const { data, sha256 } = encodeBackup(
    {
      createdAt: input.now.toISOString(),
      kind: input.kind,
      label: input.label,
      school: school.schoolName,
    },
    dump,
  );
  const backup = await db.backup.create({
    data: {
      kind: input.kind,
      periodKey: input.periodKey,
      label: input.label,
      fileName: fileNameFor(input.kind, input.now),
      sizeBytes: data.length,
      sha256,
      counts: dump.counts,
      data: new Uint8Array(data),
      createdById: input.createdById,
    },
    select: { id: true, label: true, sizeBytes: true, kind: true, fileName: true },
  });
  await prune(input.kind);
  return backup;
};

/** A backup on demand, from the dashboard. */
export const createManualBackup = async (actor: ServiceActor) => {
  assertCan(actor, 'backup.manage');
  await enforceRateLimit('backup-create', actor.id);
  const now = new Date();
  const backup = await makeBackup({
    kind: 'MANUAL',
    label: `On demand by ${actor.label}`,
    periodKey: null,
    createdById: auditActorFor(actor).userId,
    now,
  });
  if (!backup) throw new Error('Backup was not created');
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'BACKUP_CREATED',
    entityType: 'Backup',
    entityId: backup.id,
    entityLabel: backup.label,
    after: { kind: backup.kind, sizeBytes: backup.sizeBytes },
    ...auditContextFor(actor),
  });
  return backup;
};

/**
 * The nightly check: this week's backup, and a backup for any term or
 * session that ended in the last three weeks and has none yet.
 */
export const runScheduledBackups = async (now = new Date()) => {
  const made: { kind: BackupKind; label: string }[] = [];
  const record = async (backup: Awaited<ReturnType<typeof makeBackup>>) => {
    if (!backup) return;
    made.push({ kind: backup.kind, label: backup.label });
    await recordAudit({
      actor: { userId: null, label: 'Backup schedule', type: 'SYSTEM' },
      action: 'BACKUP_CREATED',
      entityType: 'Backup',
      entityId: backup.id,
      entityLabel: backup.label,
      after: { kind: backup.kind, sizeBytes: backup.sizeBytes },
    });
  };

  const since = new Date(now.getTime() - CATCH_UP_DAYS * 86_400_000);
  const [terms, sessions] = await Promise.all([
    db.term.findMany({
      where: { endsOn: { lt: now, gte: since } },
      select: { id: true, name: true, session: { select: { name: true } } },
      orderBy: { endsOn: 'asc' },
    }),
    db.academicSession.findMany({
      where: { endsOn: { lt: now, gte: since } },
      select: { id: true, name: true },
      orderBy: { endsOn: 'asc' },
    }),
  ]);
  for (const term of terms) {
    await record(
      await makeBackup({
        kind: 'TERMLY',
        label: `End of ${TERM_LABEL[term.name].toLowerCase()}, ${term.session.name}`,
        periodKey: term.id,
        createdById: null,
        now,
      }),
    );
  }
  for (const session of sessions) {
    await record(
      await makeBackup({
        kind: 'SESSION',
        label: `End of the ${session.name} session`,
        periodKey: session.id,
        createdById: null,
        now,
      }),
    );
  }
  const week = isoWeekKey(now);
  await record(
    await makeBackup({
      kind: 'WEEKLY',
      label: `Week ${week.slice(6)}, ${week.slice(0, 4)}`,
      periodKey: week,
      createdById: null,
      now,
    }),
  );
  return made;
};

export const listBackups = async (actor: ServiceActor) => {
  assertCan(actor, 'backup.manage');
  return db.backup.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      kind: true,
      label: true,
      fileName: true,
      sizeBytes: true,
      sha256: true,
      counts: true,
      createdAt: true,
    },
  });
};

/** The file, for download. Every download is audited and alerted. */
export const downloadBackup = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'backup.manage');
  const backup = await db.backup.findUnique({ where: { id } });
  if (!backup) throw new NotFoundError('Backup');
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'DOWNLOADED',
    entityType: 'Backup',
    entityId: backup.id,
    entityLabel: backup.label,
    ...auditContextFor(actor),
  });
  await alertSecurityEvent(actor, {
    title: 'records backup downloaded',
    detail: `"${backup.label}" (${(backup.sizeBytes / 1_048_576).toFixed(1)} MB, every student record, result and payment, with password hashes) was downloaded.`,
  });
  return backup;
};

export const deleteBackup = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'backup.manage');
  const backup = await db.backup.findUnique({
    where: { id },
    select: { id: true, label: true, kind: true },
  });
  if (!backup) throw new NotFoundError('Backup');
  await db.$transaction(async (tx) => {
    await tx.backup.delete({ where: { id } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'Backup',
        entityId: id,
        entityLabel: backup.label,
        before: { kind: backup.kind },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};
