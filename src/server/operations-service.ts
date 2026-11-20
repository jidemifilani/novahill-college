import 'server-only';

import { cache } from 'react';

import { parseWith } from '@/lib/api/validate';
import { diffSnapshots, recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { assertCan } from '@/lib/rbac/guard';
import { operationsSchema, type OperationsOutput } from '@/lib/validation/admin';

import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Operations settings: one validated JSON document under `school.operations`.
 * Like the school profile, a missing or invalid stored field falls back to
 * its default, so a bad value can never take a page down.
 */

export const OPERATIONS_KEY = 'school.operations';

export type Operations = OperationsOutput;

export const DEFAULT_OPERATIONS: Operations = {
  dpoName: 'Data Protection Officer',
  dpoEmail: 'privacy@novahill.example',
  applicationRetentionMonths: 24,
  messageRetentionMonths: 12,
  applicationFeeNaira: 0,
  acceptanceFeeNaira: 0,
  offerAcceptanceDays: 14,
  bankName: '',
  bankAccountName: '',
  bankAccountNumber: '',
  whatsappNumber: '',
  tourVideoUrl: '',
  safeguardingLeadName: '',
  safeguardingEmail: '',
};

const coerce = (stored: unknown): Operations => {
  const merged = { ...DEFAULT_OPERATIONS, ...(typeof stored === 'object' && stored ? stored : {}) };
  const parsed = operationsSchema.safeParse(merged);
  if (parsed.success) return parsed.data;
  // Keep every field that is valid on its own; reset only the broken ones.
  const result: Record<string, unknown> = { ...DEFAULT_OPERATIONS };
  for (const key of Object.keys(DEFAULT_OPERATIONS) as (keyof Operations)[]) {
    const single = operationsSchema.shape[key].safeParse(merged[key]);
    if (single.success) result[key] = single.data;
  }
  return result as Operations;
};

export const getOperations = cache(async (): Promise<Operations> => {
  const row = await db.setting.findUnique({
    where: { key: OPERATIONS_KEY },
    select: { value: true },
  });
  return coerce(row?.value);
});

/** Kobo helpers so callers never multiply naira by hand. */
export const applicationFeeKobo = (ops: Operations) => ops.applicationFeeNaira * 100;
export const acceptanceFeeKobo = (ops: Operations) => ops.acceptanceFeeNaira * 100;

export const updateOperations = async (
  actor: ServiceActor,
  input: unknown,
): Promise<Operations> => {
  assertCan(actor, 'setting.update');
  const next = parseWith(operationsSchema, input);
  return db.$transaction(async (tx) => {
    const existing = await tx.setting.findUnique({
      where: { key: OPERATIONS_KEY },
      select: { value: true },
    });
    const before = coerce(existing?.value);
    await tx.setting.upsert({
      where: { key: OPERATIONS_KEY },
      create: { key: OPERATIONS_KEY, value: next, updatedById: actor.id },
      update: { value: next, updatedById: actor.id },
    });
    const diff = diffSnapshots(before, next);
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'SETTING_UPDATED',
        entityType: 'Setting',
        entityId: OPERATIONS_KEY,
        entityLabel: 'Operations settings',
        before: diff.before,
        after: diff.after,
        ...auditContextFor(actor),
      },
      tx,
    );
    return next;
  });
};
