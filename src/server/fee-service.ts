import 'server-only';
import { parseWith } from '@/lib/api/validate';

import { NotFoundError, ValidationError } from '@/lib/api/errors';
import { diffSnapshots, recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { nairaToKobo } from '@/lib/money';
import { assertCan } from '@/lib/rbac/guard';
import { feeItemSchema } from '@/lib/validation/admin';

import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/** The published fee schedule shown on the admissions page. */

export const listActiveFees = async () =>
  db.feeItem.findMany({
    where: { isActive: true },
    orderBy: [{ group: 'asc' }, { sortOrder: 'asc' }, { label: 'asc' }],
  });

export const listAllFees = async (actor: ServiceActor) => {
  assertCan(actor, 'fee.manage');
  return db.feeItem.findMany({
    orderBy: [{ group: 'asc' }, { sortOrder: 'asc' }, { label: 'asc' }],
  });
};

const toData = (input: unknown) => {
  const data = parseWith(feeItemSchema, input);
  const amountKobo = nairaToKobo(data.amount);
  if (amountKobo === null || amountKobo <= 0) {
    throw new ValidationError([
      { path: 'amount', message: 'Enter an amount above zero, like 85,000.' },
    ]);
  }
  return {
    label: data.label,
    group: data.group,
    amountKobo,
    frequency: data.frequency,
    note: data.note ?? null,
    sortOrder: data.sortOrder,
    isActive: data.isActive,
  };
};

export const createFee = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'fee.manage');
  const data = toData(input);
  return db.$transaction(async (tx) => {
    const fee = await tx.feeItem.create({ data });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'CREATE',
        entityType: 'FeeItem',
        entityId: fee.id,
        entityLabel: fee.label,
        after: data,
        ...auditContextFor(actor),
      },
      tx,
    );
    return fee;
  });
};

export const updateFee = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'fee.manage');
  const data = toData(input);
  return db.$transaction(async (tx) => {
    const existing = await tx.feeItem.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Fee item');
    const fee = await tx.feeItem.update({ where: { id }, data });
    const { id: _a, createdAt: _b, updatedAt: _c, ...before } = existing;
    const diff = diffSnapshots(before, data);
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'FeeItem',
        entityId: id,
        entityLabel: fee.label,
        before: diff.before,
        after: diff.after,
        ...auditContextFor(actor),
      },
      tx,
    );
    return fee;
  });
};

export const deleteFee = async (actor: ServiceActor, id: string): Promise<void> => {
  assertCan(actor, 'fee.manage');
  await db.$transaction(async (tx) => {
    const existing = await tx.feeItem.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Fee item');
    await tx.feeItem.delete({ where: { id } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'FeeItem',
        entityId: id,
        entityLabel: existing.label,
        before: { label: existing.label, amountKobo: existing.amountKobo },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};
