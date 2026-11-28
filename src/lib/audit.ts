import 'server-only';

import type { Prisma } from '@/generated/prisma/client';

import { db, type DbClient } from './db';
import { logger, redact } from './logger';

/**
 * Audit trail (CLAUDE.md section 6: actor, action, entity, before/after diff, IP).
 *
 * Append-only. When a mutation runs in a transaction, pass the transaction
 * client so the record and its trail commit or roll back together. Values are
 * redacted before storage, so a password hash can never land in the trail.
 */

export type AuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'RESTORE'
  | 'PUBLISH'
  | 'UNPUBLISH'
  | 'STATUS_CHANGED'
  | 'ENROLLED'
  | 'SCORES_SAVED'
  | 'LOGIN'
  | 'LOGIN_FAILED'
  | 'LOCKED_OUT'
  | 'UNLOCKED'
  | 'LOGOUT'
  | 'PASSWORD_CHANGED'
  | 'PASSWORD_RESET_REQUESTED'
  | 'PASSWORD_RESET_COMPLETED'
  | 'PASSWORD_FORCE_RESET'
  | 'ROLES_ASSIGNED'
  | 'PERMISSIONS_CHANGED'
  | 'SESSIONS_REVOKED'
  | 'SETTING_UPDATED'
  | 'SUBMITTED'
  | 'EXPORTED'
  | 'RETENTION_RUN'
  | 'MFA_ENABLED'
  | 'MFA_DISABLED'
  | 'MFA_RESET'
  | 'RECOVERY_CODE_USED'
  | 'SSO_LOGIN'
  | 'INVITED'
  | 'LINKED'
  | 'UNLINKED'
  | 'INVOICES_ISSUED'
  | 'PAYMENT_RECEIVED'
  | 'PAYMENT_RECORDED'
  | 'PAYMENT_FAILED'
  | 'VOIDED'
  | 'REMINDERS_SENT'
  | 'BOOKED'
  | 'UPLOADED'
  | 'IMPORTED'
  | 'PROMOTED'
  | 'PROMOTION_REVERTED'
  | 'ATTENDANCE_MARKED'
  | 'APPROVED'
  | 'RETURNED'
  | 'JOINED'
  | 'LEFT'
  | 'SENT'
  | 'PIN_ISSUED'
  | 'PIN_USED'
  | 'PIN_REVOKED'
  | 'BACKUP_CREATED'
  | 'DOWNLOADED'
  | 'VIEWED';

export type AuditActorType = 'USER' | 'STUDENT' | 'PARENT' | 'PUBLIC' | 'SYSTEM';

export type AuditActor = {
  userId?: string | null;
  label?: string | null;
  type?: AuditActorType;
};

export type AuditEntry = {
  actor: AuditActor;
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  entityLabel?: string | null;
  before?: unknown;
  after?: unknown;
  ipAddress?: string | null | undefined;
  userAgent?: string | null | undefined;
  requestId?: string | null | undefined;
};

const asJson = (value: unknown): Prisma.InputJsonValue | undefined => {
  if (value === undefined || value === null) return undefined;
  return redact(value) as Prisma.InputJsonValue;
};

/**
 * Writes one entry. Inside a transaction a failure throws, so the mutation
 * rolls back with it. Outside one (sign-in events) a failure is logged only.
 */
export const recordAudit = async (entry: AuditEntry, client: DbClient = db): Promise<void> => {
  const data = {
    actorUserId: entry.actor.userId ?? null,
    actorLabel: entry.actor.label?.slice(0, 255) ?? null,
    actorType: entry.actor.type ?? 'USER',
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    entityLabel: entry.entityLabel?.slice(0, 240) ?? null,
    before: asJson(entry.before),
    after: asJson(entry.after),
    ipAddress: entry.ipAddress ?? null,
    userAgent: entry.userAgent?.slice(0, 512) ?? null,
    requestId: entry.requestId ?? null,
  };

  if (client !== db) {
    await client.auditLog.create({ data });
    return;
  }

  try {
    await db.auditLog.create({ data });
  } catch (error) {
    logger.error('Failed to write audit log entry', {
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      error,
    });
  }
};

const isEqual = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (a === null || b === null || a === undefined || b === undefined) return false;
  if (typeof a !== typeof b) return false;
  if (typeof a === 'object') return JSON.stringify(a) === JSON.stringify(b);
  return false;
};

/** Reduces two snapshots to the fields that changed: "status: A -> B". */
export const diffSnapshots = (
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
): { before: Record<string, unknown>; after: Record<string, unknown> } => {
  if (!before) return { before: {}, after: after ? { ...after } : {} };
  if (!after) return { before: { ...before }, after: {} };

  const beforeDiff: Record<string, unknown> = {};
  const afterDiff: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (!isEqual(before[key], after[key])) {
      beforeDiff[key] = before[key] ?? null;
      afterDiff[key] = after[key] ?? null;
    }
  }
  return { before: beforeDiff, after: afterDiff };
};
