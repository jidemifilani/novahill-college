import 'server-only';

import { NotFoundError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { CONCERN_STATUS_LABEL } from '@/lib/labels';
import { sendMail, staffNoticeEmail } from '@/lib/mailer';
import { enforceRateLimit } from '@/lib/rate-limit';
import { assertCan } from '@/lib/rbac/guard';
import type { ClientInfo } from '@/lib/request';
import { concernUpdateSchema, safeguardingConcernSchema } from '@/lib/validation/community';
import type { ConcernStatus } from '@/generated/prisma/client';

import { nextConcernReference } from './counter';
import { getOperations } from './operations-service';
import { getSchoolProfile } from './settings-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Confidential safeguarding reports (recommendation 56).
 *
 * - Only holders of safeguarding.manage can read a concern, and every time
 *   one is opened the audit log records who read it.
 * - The alert email says that a concern arrived, never what it says.
 * - An anonymous report keeps no name, contact or IP address, even in the
 *   audit log.
 * - Concerns are never removed by the retention clean-up.
 */

const appUrl = (path: string) => `${serverEnv.APP_URL.replace(/\/$/, '')}${path}`;

export const submitConcern = async (input: unknown, client: ClientInfo) => {
  await enforceRateLimit('public-form', `safeguarding:${client.ipAddress ?? 'unknown'}`);
  const data = parseWith(safeguardingConcernSchema, input);
  const anonymous = data.anonymous;

  const concern = await db.$transaction(async (tx) => {
    const reference = await nextConcernReference(tx, new Date().getUTCFullYear());
    const created = await tx.safeguardingConcern.create({
      data: {
        reference,
        reporterRole: data.reporterRole,
        anonymous,
        reporterName: anonymous ? null : (data.reporterName ?? null),
        reporterContact: anonymous ? null : (data.reporterContact ?? null),
        aboutName: data.aboutName ?? null,
        concern: data.concern,
        urgent: data.urgent,
      },
      select: { id: true, reference: true },
    });
    await recordAudit(
      {
        actor: { userId: null, label: 'Safeguarding form', type: 'PUBLIC' },
        action: 'SUBMITTED',
        entityType: 'SafeguardingConcern',
        entityId: created.id,
        entityLabel: reference,
        after: { urgent: data.urgent, anonymous },
        // No IP address or browser: the reporter may need to stay unknown.
      },
      tx,
    );
    return created;
  });

  const [ops, school] = await Promise.all([getOperations(), getSchoolProfile()]);
  const to = ops.safeguardingEmail || serverEnv.SCHOOL_NOTIFY_EMAIL;
  if (to) {
    await sendMail({
      to,
      ...staffNoticeEmail(
        school.schoolName,
        `${data.urgent ? 'URGENT: ' : ''}Safeguarding concern ${concern.reference}`,
        [
          `A ${data.urgent ? 'concern marked urgent' : 'concern'} was reported through the confidential form.`,
          'For confidentiality this email does not include any details.',
          `Sign in to read it: ${appUrl(`/admin/safeguarding/${concern.id}`)}`,
        ],
      ),
    });
  }
  return { reference: concern.reference };
};

export const listConcerns = async (
  actor: ServiceActor,
  filters: { status?: ConcernStatus | undefined },
) => {
  assertCan(actor, 'safeguarding.manage');
  const [rows, open] = await Promise.all([
    db.safeguardingConcern.findMany({
      where: filters.status ? { status: filters.status } : {},
      orderBy: [{ createdAt: 'desc' }],
      take: 200,
      select: {
        id: true,
        reference: true,
        reporterRole: true,
        anonymous: true,
        urgent: true,
        status: true,
        aboutName: true,
        createdAt: true,
      },
    }),
    db.safeguardingConcern.count({ where: { status: { not: 'CLOSED' } } }),
  ]);
  return { rows, open };
};

/** Opens one concern. Every reading is recorded. */
export const getConcern = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'safeguarding.manage');
  const concern = await db.safeguardingConcern.findUnique({ where: { id } });
  if (!concern) throw new NotFoundError('Concern');
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'VIEWED',
    entityType: 'SafeguardingConcern',
    entityId: id,
    entityLabel: concern.reference,
    ...auditContextFor(actor),
  });
  const handler = concern.handledById
    ? await db.user.findUnique({
        where: { id: concern.handledById },
        select: { firstName: true, lastName: true },
      })
    : null;
  return { ...concern, handler: handler ? `${handler.firstName} ${handler.lastName}` : null };
};

export const updateConcern = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'safeguarding.manage');
  const data = parseWith(concernUpdateSchema, input);
  return db.$transaction(async (tx) => {
    const existing = await tx.safeguardingConcern.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Concern');
    const updated = await tx.safeguardingConcern.update({
      where: { id },
      data: {
        status: data.status,
        actionNotes: data.actionNotes ?? null,
        handledById: auditActorFor(actor).userId,
        closedAt: data.status === 'CLOSED' ? (existing.closedAt ?? new Date()) : null,
      },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: existing.status === updated.status ? 'UPDATE' : 'STATUS_CHANGED',
        entityType: 'SafeguardingConcern',
        entityId: id,
        entityLabel: existing.reference,
        // The record of who did what, without the content of the notes.
        before: { status: CONCERN_STATUS_LABEL[existing.status] },
        after: {
          status: CONCERN_STATUS_LABEL[updated.status],
          notesChanged: existing.actionNotes !== updated.actionNotes,
        },
        ...auditContextFor(actor),
      },
      tx,
    );
    return updated;
  });
};
