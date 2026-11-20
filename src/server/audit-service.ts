import 'server-only';

import { recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { assertCan } from '@/lib/rbac/guard';
import type { Prisma } from '@/generated/prisma/client';

import { alertSecurityEvent } from './security-alerts';
import { auditActorFor, auditContextFor, type Paginated, type ServiceActor } from './types';

/** Read side of the audit trail. There is no write or delete path here by design. */

export type AuditFilters = {
  action?: string | undefined;
  entityType?: string | undefined;
  q?: string | undefined;
  page: number;
  pageSize: number;
};

const whereFor = (filters: AuditFilters): Prisma.AuditLogWhereInput => ({
  ...(filters.action ? { action: filters.action } : {}),
  ...(filters.entityType ? { entityType: filters.entityType } : {}),
  ...(filters.q
    ? {
        OR: [
          { actorLabel: { contains: filters.q, mode: 'insensitive' } },
          { entityLabel: { contains: filters.q, mode: 'insensitive' } },
          { ipAddress: { contains: filters.q } },
        ],
      }
    : {}),
});

export const listAuditLogs = async (actor: ServiceActor, filters: AuditFilters) => {
  assertCan(actor, 'audit.read');
  const where = whereFor(filters);
  const [total, items, actions, entityTypes] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
    db.auditLog.findMany({
      distinct: ['action'],
      select: { action: true },
      orderBy: { action: 'asc' },
    }),
    db.auditLog.findMany({
      distinct: ['entityType'],
      select: { entityType: true },
      orderBy: { entityType: 'asc' },
    }),
  ]);
  const page: Paginated<(typeof items)[number]> = {
    items,
    total,
    page: filters.page,
    pageSize: filters.pageSize,
  };
  return {
    ...page,
    actions: actions.map((row) => row.action),
    entityTypes: entityTypes.map((row) => row.entityType),
  };
};

export const exportAuditLogs = async (
  actor: ServiceActor,
  filters: Omit<AuditFilters, 'page' | 'pageSize'>,
) => {
  assertCan(actor, 'audit.export');
  const rows = await db.auditLog.findMany({
    where: whereFor({ ...filters, page: 1, pageSize: 1 }),
    orderBy: { createdAt: 'desc' },
    take: 10_000,
  });
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'EXPORTED',
    entityType: 'AuditLog',
    entityLabel: `${rows.length} entries`,
    ...auditContextFor(actor),
  });
  await alertSecurityEvent(actor, {
    title: 'audit log exported',
    detail: `${rows.length} audit log entries were downloaded as CSV.`,
  });
  return rows;
};
