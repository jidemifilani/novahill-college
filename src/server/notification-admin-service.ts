import 'server-only';

import { z } from 'zod';

import { ValidationError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { maskEmail, maskPhone, toE164 } from '@/lib/phone';
import { assertCan } from '@/lib/rbac/guard';
import type { NotifyChannel } from '@/generated/prisma/enums';

import { channelStatus, notify } from './notifications';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/** Staff view of what the school sent, with recipients masked. */
export const listNotifications = async (
  actor: ServiceActor,
  filters: { channel?: string | undefined; status?: string | undefined },
) => {
  assertCan(actor, 'notification.read');
  const channel = ['WHATSAPP', 'SMS', 'EMAIL'].includes(filters.channel ?? '')
    ? (filters.channel as NotifyChannel)
    : undefined;
  const status = ['SENT', 'LOGGED', 'SKIPPED', 'FAILED'].includes(filters.status ?? '')
    ? filters.status
    : undefined;
  const where = { ...(channel ? { channel } : {}), ...(status ? { status } : {}) };
  const [rows, counts] = await Promise.all([
    db.notificationLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: 200 }),
    db.notificationLog.groupBy({
      by: ['status'],
      where: { createdAt: { gte: new Date(Date.now() - 7 * 86_400_000) } },
      _count: { _all: true },
    }),
  ]);
  return {
    rows: rows.map((row) => ({
      ...row,
      recipient: row.channel === 'EMAIL' ? maskEmail(row.recipient) : maskPhone(row.recipient),
    })),
    lastWeek: Object.fromEntries(counts.map((entry) => [entry.status, entry._count._all])),
    channels: await channelStatus(),
  };
};

const testSchema = z.object({
  channel: z.enum(['WHATSAPP', 'SMS', 'EMAIL'], 'Choose a channel.'),
  to: z.string().trim().min(5, 'Enter a phone number or email address.').max(255),
});

/** Sends one test message so staff can prove a channel works at go-live. */
export const sendTestNotification = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'setting.update');
  const data = parseWith(testSchema, input);
  const isEmail = data.channel === 'EMAIL';
  if (isEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.to)) {
    throw new ValidationError([{ path: 'to', message: 'Enter an email address.' }]);
  }
  if (!isEmail && !toE164(data.to)) {
    throw new ValidationError([
      { path: 'to', message: 'Enter a phone number like 0803 123 4567 or +234 803 123 4567.' },
    ]);
  }
  const result = await notify(
    isEmail
      ? { name: 'Test', email: data.to, preferred: 'EMAIL' }
      : { name: 'Test', phone: data.to, preferred: data.channel },
    'test_message',
    {},
    { channels: isEmail ? 'all' : 'instant', subject: { type: 'Test', id: actor.id } },
  );
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'SENT',
    entityType: 'Notification',
    entityLabel: `Test ${data.channel}`,
    after: { channel: data.channel },
    ...auditContextFor(actor),
  });
  return result;
};
