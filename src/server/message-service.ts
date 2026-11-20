import 'server-only';
import { parseWith } from '@/lib/api/validate';

import { NotFoundError } from '@/lib/api/errors';
import { recordAudit } from '@/lib/audit';
import type { RequestContext } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { MESSAGE_TOPIC_LABEL } from '@/lib/labels';
import { sendMail, staffNoticeEmail } from '@/lib/mailer';
import { enforceRateLimit } from '@/lib/rate-limit';
import { assertCan } from '@/lib/rbac/guard';
import { messageUpdateSchema } from '@/lib/validation/admin';
import type { contactSchema } from '@/lib/validation/public';
import type { MessageStatus, Prisma } from '@/generated/prisma/client';
import type { z } from 'zod';

import { getSchoolProfile } from './settings-service';
import { auditActorFor, auditContextFor, type Paginated, type ServiceActor } from './types';

/** The contact-form inbox. */

export const submitContactMessage = async (
  data: z.output<typeof contactSchema>,
  context: RequestContext,
): Promise<{ id: string }> => {
  if (context.ipAddress) await enforceRateLimit('contact-submit', context.ipAddress);
  await enforceRateLimit('contact-submit', `email:${data.email}`);

  const message = await db.$transaction(async (tx) => {
    const created = await tx.contactMessage.create({
      data: {
        name: data.name,
        email: data.email,
        phone: data.phone ?? null,
        topic: data.topic,
        subject: data.subject,
        body: data.body,
        ipAddress: context.ipAddress ?? null,
      },
      select: { id: true },
    });
    await recordAudit(
      {
        actor: { userId: null, label: data.email, type: 'PUBLIC' },
        action: 'SUBMITTED',
        entityType: 'ContactMessage',
        entityId: created.id,
        entityLabel: data.subject,
        after: { topic: data.topic },
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      },
      tx,
    );
    return created;
  });

  if (serverEnv.SCHOOL_NOTIFY_EMAIL) {
    const school = await getSchoolProfile();
    await sendMail({
      to: serverEnv.SCHOOL_NOTIFY_EMAIL,
      ...staffNoticeEmail(school.schoolName, `New message: ${data.subject}`, [
        `${data.name} <${data.email}> wrote about ${MESSAGE_TOPIC_LABEL[data.topic]}.`,
        `Read it at ${serverEnv.APP_URL}/admin/messages/${message.id}`,
      ]),
    });
  }
  return message;
};

export type MessageListItem = {
  id: string;
  name: string;
  email: string;
  subject: string;
  topic: string;
  status: MessageStatus;
  createdAt: Date;
};

export const listMessages = async (
  actor: ServiceActor,
  filters: { status?: MessageStatus | undefined; page: number; pageSize: number },
): Promise<Paginated<MessageListItem>> => {
  assertCan(actor, 'message.read');
  const where: Prisma.ContactMessageWhereInput = {
    deletedAt: null,
    ...(filters.status ? { status: filters.status } : {}),
  };
  const [total, rows] = await Promise.all([
    db.contactMessage.count({ where }),
    db.contactMessage.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
      select: {
        id: true,
        name: true,
        email: true,
        subject: true,
        topic: true,
        status: true,
        createdAt: true,
      },
    }),
  ]);
  return {
    total,
    page: filters.page,
    pageSize: filters.pageSize,
    items: rows.map((row) => ({ ...row, topic: MESSAGE_TOPIC_LABEL[row.topic] })),
  };
};

export const getMessage = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'message.read');
  const message = await db.contactMessage.findFirst({
    where: { id, deletedAt: null },
    include: { handledBy: { select: { firstName: true, lastName: true } } },
  });
  if (!message) throw new NotFoundError('Message');
  return message;
};

export const updateMessage = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'message.update');
  const data = parseWith(messageUpdateSchema, input);
  return db.$transaction(async (tx) => {
    const existing = await tx.contactMessage.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundError('Message');
    const updated = await tx.contactMessage.update({
      where: { id },
      data: {
        status: data.status,
        internalNote: data.internalNote ?? existing.internalNote,
        handledById: actor.id,
        handledAt: new Date(),
      },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: existing.status === data.status ? 'UPDATE' : 'STATUS_CHANGED',
        entityType: 'ContactMessage',
        entityId: id,
        entityLabel: existing.subject,
        before: { status: existing.status, internalNote: existing.internalNote },
        after: { status: updated.status, internalNote: updated.internalNote },
        ...auditContextFor(actor),
      },
      tx,
    );
    return updated;
  });
};

export const archiveMessage = async (actor: ServiceActor, id: string): Promise<void> => {
  assertCan(actor, 'message.delete');
  await db.$transaction(async (tx) => {
    const existing = await tx.contactMessage.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundError('Message');
    await tx.contactMessage.update({ where: { id }, data: { deletedAt: new Date() } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'ContactMessage',
        entityId: id,
        entityLabel: existing.subject,
        before: { status: existing.status },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

export const countNewMessages = async (): Promise<number> =>
  db.contactMessage.count({ where: { deletedAt: null, status: 'NEW' } });
