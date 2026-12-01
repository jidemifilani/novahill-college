import 'server-only';

import { z } from 'zod';

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
  ValidationError,
} from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { isProduction, serverEnv } from '@/lib/env';
import { logger } from '@/lib/logger';
import { sendMail, staffNoticeEmail } from '@/lib/mailer';
import { reportError } from '@/lib/monitoring/error-reporter';
import { maskPhone, toE164 } from '@/lib/phone';
import { consumeRateLimit } from '@/lib/rate-limit';
import { assertCan, can } from '@/lib/rbac/guard';
import { chatActionSchema, simulateSchema, staffReplySchema } from '@/lib/validation/whatsapp';
import type { IncomingMessage, StatusUpdate } from '@/lib/whatsapp/incoming';
import { toMessages, type Option, type Reply } from '@/lib/whatsapp/messages';
import { clip, codeIn, emailIn, normalise } from '@/lib/whatsapp/text';
import type { Prisma, WhatsAppChat } from '@/generated/prisma/client';

import { getSchoolProfile } from '../settings-service';
import { auditActorFor, auditContextFor, type ServiceActor } from '../types';

import { readState, respond, type BotInput } from './bot';
import { sendChatMessage, showTyping, type SendOutcome } from './cloud';
import { getWhatsAppConfig } from './config';
import { unlinkParent } from './family';

/**
 * WhatsApp conversations: receiving a message exactly once, letting the bot
 * answer it, and the staff inbox where people take over from the bot.
 */

/** WhatsApp only delivers typed replies this long after a person last wrote. */
export const REPLY_WINDOW_HOURS = 24;
/** Meta retries undelivered messages for days. An old one waits for staff instead. */
const STALE_MINUTES = 15;
const LEASE_SECONDS = 60;
const LEASE_TRIES = 20;

const SORRY =
  'Sorry, something went wrong on our side. Please try again in a minute, or type AGENT to talk to a person.';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const isDuplicate = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';

// ── Receiving ───────────────────────────────────────────────────────────────

/**
 * The chat a message belongs to. Meta's own id is the steady one; the phone
 * number joins it when it is known, and an older chat known only by number is
 * adopted rather than duplicated.
 */
const findOrCreateChat = async (who: {
  phone: string | null;
  userId: string | null;
  name: string | null;
}): Promise<WhatsAppChat> => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const [byUser, byPhone] = await Promise.all([
      who.userId ? db.whatsAppChat.findUnique({ where: { userId: who.userId } }) : null,
      who.phone ? db.whatsAppChat.findUnique({ where: { phone: who.phone } }) : null,
    ]);
    const chat = byUser ?? byPhone;
    try {
      if (!chat) {
        return await db.whatsAppChat.create({
          data: { userId: who.userId, phone: who.phone, name: who.name },
        });
      }
      const data: Prisma.WhatsAppChatUncheckedUpdateInput = {};
      if (who.name && who.name !== chat.name) data.name = who.name;
      if (who.phone && chat.phone !== who.phone) {
        // The number now belongs to this person: nobody else keeps it, and
        // whatever was connected through the old number ends.
        if (byPhone && byPhone.id !== chat.id) {
          await db.whatsAppChat.update({
            where: { id: byPhone.id },
            data: { phone: null, guardianId: null, linkedUntil: null },
          });
        }
        data.phone = who.phone;
        if (chat.phone) Object.assign(data, { guardianId: null, linkedUntil: null });
      }
      if (who.userId && chat.userId !== who.userId) {
        // Same number, different person at Meta (a recycled SIM): start clean.
        data.userId = who.userId;
        if (chat.userId) {
          Object.assign(data, { guardianId: null, linkedUntil: null, state: {}, name: who.name });
        }
      }
      return Object.keys(data).length === 0
        ? chat
        : await db.whatsAppChat.update({ where: { id: chat.id }, data });
    } catch (error) {
      // Two messages from a new person at once: the other one created the chat.
      if (!isDuplicate(error)) throw error;
    }
  }
  throw new Error('Could not open the WhatsApp chat');
};

/** One answer at a time per chat, so two quick messages cannot answer from the same place. */
const lease = async (chatId: string): Promise<void> => {
  for (let attempt = 0; attempt < LEASE_TRIES; attempt += 1) {
    const now = new Date();
    const claimed = await db.whatsAppChat.updateMany({
      where: { id: chatId, OR: [{ leasedUntil: null }, { leasedUntil: { lt: now } }] },
      data: { leasedUntil: new Date(now.getTime() + LEASE_SECONDS * 1000) },
    });
    if (claimed.count === 1) return;
    await sleep(500);
  }
};

/** What staff may see of an incoming message. */
const incomingBody = (
  message: Pick<IncomingMessage, 'text' | 'sharedPhone' | 'media'>,
  state: unknown,
): { body: string; isPrivate: boolean } => {
  if (message.sharedPhone) return { body: '[shared their phone number]', isPrivate: true };
  if (message.media) return { body: `[${message.media}]`, isPrivate: false };
  const { flow } = readState(state);
  if (flow?.kind === 'verify' && codeIn(message.text))
    return { body: '[one-time code]', isPrivate: true };
  // An address typed to prove who they are is nobody else's business.
  if (flow?.kind === 'status-email' && emailIn(message.text))
    return { body: '[email address]', isPrivate: true };
  return { body: clip(message.text || '[empty message]', 4096), isPrivate: false };
};

const alertOffice = async (chat: Pick<WhatsAppChat, 'id' | 'name' | 'phone'>) => {
  if (!serverEnv.SCHOOL_NOTIFY_EMAIL) return;
  try {
    const school = await getSchoolProfile();
    await sendMail({
      to: serverEnv.SCHOOL_NOTIFY_EMAIL,
      ...staffNoticeEmail(school.schoolName, 'Someone is waiting on WhatsApp', [
        `${chat.name ?? (chat.phone ? maskPhone(chat.phone) : 'A visitor')} asked for a member of staff.`,
        `Answer at ${serverEnv.APP_URL.replace(/\/$/, '')}/admin/whatsapp/${chat.id} within ${REPLY_WINDOW_HOURS} hours: WhatsApp does not deliver replies after that.`,
      ]),
    });
  } catch (error) {
    logger.warn('Could not email the office about a WhatsApp chat', { error });
  }
};

const storeReply = async (chatId: string, reply: Reply, outcome: SendOutcome): Promise<void> => {
  await db.whatsAppMessage.create({
    data: {
      chatId,
      author: reply.author ?? 'BOT',
      body: clip(reply.privateLabel ?? reply.text, 4096),
      isPrivate: reply.privateLabel !== undefined,
      // A list of children or terms is as private as the text above it.
      ...(reply.options && !reply.privateLabel
        ? { options: reply.options.map(({ id, title }) => ({ id, title })) }
        : {}),
      status: outcome.status,
      providerId: outcome.providerId?.slice(0, 160) ?? null,
      error: outcome.error?.slice(0, 500) ?? null,
    },
  });
};

const deliver = async (chat: WhatsAppChat, replies: Reply[]): Promise<void> => {
  for (const reply of replies) {
    let outcome: SendOutcome = { status: 'LOGGED' };
    if (!chat.simulated) {
      for (const message of toMessages(reply)) {
        outcome = await sendChatMessage(chat, message);
        if (outcome.status === 'FAILED' || outcome.status === 'SKIPPED') break;
      }
      if (outcome.status === 'LOGGED') {
        logger.info('WhatsApp reply (log transport)', { text: reply.privateLabel ?? reply.text });
      }
    }
    await storeReply(chat.id, reply, outcome);
  }
};

/** Runs the bot for one message and delivers what it says. */
const answer = async (
  chat: WhatsAppChat,
  input: BotInput,
): Promise<{ replies: Reply[]; handover: boolean }> => {
  const result = await respond(chat, input);
  await deliver(chat, result.replies);
  await db.whatsAppChat.update({
    where: { id: chat.id },
    data: {
      state: result.state,
      lastMessageAt: new Date(),
      ...(result.handover
        ? { mode: 'STAFF', waitingSince: new Date(), unread: { increment: 1 } }
        : {}),
    },
  });
  if (result.handover && !chat.simulated) await alertOffice(chat);
  return { replies: result.replies, handover: result.handover };
};

const waitForStaff = (chatId: string, alreadyWaiting: Date | null) =>
  db.whatsAppChat.update({
    where: { id: chatId },
    data: { waitingSince: alreadyWaiting ?? new Date(), unread: { increment: 1 } },
  });

/** Handles one incoming message. Safe to call twice with the same message. */
export const receiveMessage = async (message: IncomingMessage): Promise<void> => {
  const seen = await db.whatsAppMessage.findUnique({
    where: { providerId: message.id },
    select: { id: true },
  });
  if (seen) return;
  let chat = await findOrCreateChat({
    phone: message.sharedPhone ?? message.phone,
    userId: message.userId,
    name: message.name,
  });
  // Flooding is not stored, answered or forwarded to staff.
  if (!(await consumeRateLimit('whatsapp-inbound', chat.id)).allowed) return;

  await lease(chat.id);
  try {
    chat = await db.whatsAppChat.findUniqueOrThrow({ where: { id: chat.id } });
    const { body, isPrivate } = incomingBody(message, chat.state);
    try {
      await db.whatsAppMessage.create({
        data: {
          chatId: chat.id,
          author: 'CONTACT',
          body,
          isPrivate,
          status: 'RECEIVED',
          providerId: message.id,
        },
      });
    } catch (error) {
      if (isDuplicate(error)) return;
      throw error;
    }
    await db.whatsAppChat.update({
      where: { id: chat.id },
      data: { lastInboundAt: new Date(), lastMessageAt: new Date() },
    });

    const config = await getWhatsAppConfig();
    const stale = Date.now() - message.sentAt.getTime() > STALE_MINUTES * 60_000;
    if (!config.bot.enabled || stale) {
      await waitForStaff(chat.id, chat.waitingSince);
      if (!chat.waitingSince) await alertOffice(chat);
      return;
    }
    if (chat.mode === 'STAFF') {
      // Staff have the chat. MENU is the one word that brings the bot back.
      const back =
        message.optionId === 'menu' || ['menu', 'main menu'].includes(normalise(message.text));
      if (!back) {
        await waitForStaff(chat.id, chat.waitingSince);
        return;
      }
      chat = await db.whatsAppChat.update({
        where: { id: chat.id },
        data: { mode: 'BOT', waitingSince: null },
      });
    }
    await showTyping(message.id);
    await answer(chat, {
      text: message.text,
      optionId: message.optionId,
      sharedPhone: message.sharedPhone !== null,
      media: message.media,
    });
  } catch (error) {
    void reportError(error, { path: '/api/webhooks/whatsapp', method: 'POST', kind: 'webhook' });
    await deliver(chat, [{ text: SORRY }]).catch(() => undefined);
    await waitForStaff(chat.id, chat.waitingSince).catch(() => undefined);
  } finally {
    await db.whatsAppChat
      .update({ where: { id: chat.id }, data: { leasedUntil: null } })
      .catch(() => undefined);
  }
};

const RANK: Record<string, number> = { SENT: 1, DELIVERED: 2, READ: 3, FAILED: 4 };

/** Delivery reports, for chat messages and for the school's notifications. */
export const applyStatus = async (update: StatusUpdate): Promise<void> => {
  const message = await db.whatsAppMessage.findUnique({
    where: { providerId: update.id },
    select: { id: true, status: true },
  });
  if (message) {
    // Reports can arrive out of order; "read" is never undone by a late "delivered".
    if ((RANK[update.status] ?? 0) > (RANK[message.status] ?? 0)) {
      await db.whatsAppMessage.update({
        where: { id: message.id },
        data: { status: update.status, ...(update.error ? { error: update.error } : {}) },
      });
    }
    return;
  }
  if (update.status === 'FAILED') {
    await db.notificationLog.updateMany({
      where: { providerId: update.id, channel: 'WHATSAPP' },
      data: { status: 'FAILED', error: update.error ?? 'WhatsApp could not deliver it' },
    });
  }
};

// ── The staff inbox ─────────────────────────────────────────────────────────

export const chatName = (chat: { name: string | null; phone: string | null }) =>
  chat.name ?? (chat.phone ? maskPhone(chat.phone) : 'WhatsApp user');

export const countWaitingChats = () =>
  db.whatsAppChat.count({ where: { simulated: false, waitingSince: { not: null } } });

export const listChats = async (
  actor: ServiceActor,
  filters: { view?: string | undefined; page: number; pageSize: number },
) => {
  assertCan(actor, 'whatsapp.reply');
  const where: Prisma.WhatsAppChatWhereInput = {
    simulated: false,
    ...(filters.view === 'waiting' ? { waitingSince: { not: null } } : {}),
    ...(filters.view === 'staff' ? { mode: 'STAFF' } : {}),
  };
  const [rows, total, waiting] = await Promise.all([
    db.whatsAppChat.findMany({
      where,
      orderBy: [{ waitingSince: { sort: 'asc', nulls: 'last' } }, { lastMessageAt: 'desc' }],
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
      include: {
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { body: true, author: true },
        },
      },
    }),
    db.whatsAppChat.count({ where }),
    countWaitingChats(),
  ]);
  return {
    items: rows.map((row) => ({
      id: row.id,
      name: chatName(row),
      phone: row.phone,
      mode: row.mode,
      waitingSince: row.waitingSince,
      unread: row.unread,
      lastMessageAt: row.lastMessageAt,
      connected: row.guardianId !== null && (row.linkedUntil ?? new Date(0)) > new Date(),
      preview: row.messages[0] ?? null,
    })),
    total,
    waiting,
  };
};

const optionsSchema = z.array(z.object({ id: z.string(), title: z.string() }));

const replyOpenUntil = (lastInboundAt: Date | null) =>
  lastInboundAt ? new Date(lastInboundAt.getTime() + REPLY_WINDOW_HOURS * 3_600_000) : null;

export const getChat = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'whatsapp.reply');
  const chat = await db.whatsAppChat.findFirst({
    where: { id, simulated: false },
    include: {
      guardian: { select: { id: true, firstName: true, lastName: true } },
      messages: { orderBy: { createdAt: 'desc' }, take: 200 },
    },
  });
  if (!chat) throw new NotFoundError('Chat');
  const senders = [
    ...new Set(chat.messages.map((message) => message.sentById).filter((value) => value !== null)),
  ];
  const staff = senders.length
    ? await db.user.findMany({
        where: { id: { in: senders } },
        select: { id: true, firstName: true, lastName: true },
      })
    : [];
  const names = new Map(staff.map((user) => [user.id, `${user.firstName} ${user.lastName}`]));
  const until = replyOpenUntil(chat.lastInboundAt);
  const { connection } = await getWhatsAppConfig();
  return {
    id: chat.id,
    name: chatName(chat),
    phone: chat.phone,
    mode: chat.mode,
    waitingSince: chat.waitingSince,
    lastInboundAt: chat.lastInboundAt,
    replyUntil: until,
    canReply: until !== null && until > new Date() && connection.mode !== 'off',
    whatsAppOff: connection.mode === 'off',
    parent:
      chat.guardian && (chat.linkedUntil ?? new Date(0)) > new Date()
        ? {
            // Who the parent is belongs to the student records.
            name: can(actor, 'student.read')
              ? `${chat.guardian.firstName} ${chat.guardian.lastName}`
              : null,
            until: chat.linkedUntil,
          }
        : null,
    messages: chat.messages.reverse().map((message) => {
      const options = optionsSchema.safeParse(message.options);
      return {
        id: message.id,
        author: message.author,
        by: message.sentById ? (names.get(message.sentById) ?? 'A member of staff') : null,
        body: message.body,
        isPrivate: message.isPrivate,
        options: options.success ? options.data : [],
        status: message.status,
        error: message.error,
        createdAt: message.createdAt,
      };
    }),
  };
};

export type ChatView = Awaited<ReturnType<typeof getChat>>;

export const replyToChat = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'whatsapp.reply');
  const data = parseWith(staffReplySchema, input);
  const chat = await db.whatsAppChat.findFirst({ where: { id, simulated: false } });
  if (!chat) throw new NotFoundError('Chat');
  const until = replyOpenUntil(chat.lastInboundAt);
  if (!until || until <= new Date()) {
    throw new PreconditionFailedError(
      `WhatsApp only delivers replies within ${REPLY_WINDOW_HOURS} hours of the person's last message. Please call them instead.`,
    );
  }
  const outcome = await sendChatMessage(chat, {
    type: 'text',
    text: { body: data.text, preview_url: false },
  });
  if (outcome.status === 'SKIPPED') {
    throw new PreconditionFailedError('WhatsApp is switched off, so the reply was not sent.');
  }
  if (outcome.status === 'FAILED') {
    throw new ConflictError(
      `WhatsApp did not accept the reply: ${outcome.error ?? 'no reason given'}`.slice(0, 300),
    );
  }
  await db.$transaction(async (tx) => {
    await tx.whatsAppMessage.create({
      data: {
        chatId: chat.id,
        author: 'STAFF',
        body: data.text,
        status: outcome.status,
        providerId: outcome.providerId?.slice(0, 160) ?? null,
        sentById: actor.id,
      },
    });
    await tx.whatsAppChat.update({
      where: { id: chat.id },
      data: { mode: 'STAFF', waitingSince: null, unread: 0, lastMessageAt: new Date() },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'SENT',
        entityType: 'WhatsAppChat',
        entityId: chat.id,
        entityLabel: chatName(chat),
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

export const actOnChat = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'whatsapp.reply');
  const { action } = parseWith(chatActionSchema, input);
  const chat = await db.whatsAppChat.findFirst({
    where: { id, simulated: false },
    include: { guardian: { select: { email: true } } },
  });
  if (!chat) throw new NotFoundError('Chat');
  if (action === 'unlink') {
    if (chat.guardianId) await unlinkParent(chat.guardianId, actor.label, chat.id);
    return;
  }
  const data: Prisma.WhatsAppChatUpdateInput =
    action === 'take'
      ? { mode: 'STAFF', unread: 0 }
      : action === 'release'
        ? { mode: 'BOT', waitingSince: null, unread: 0, state: {} }
        : { waitingSince: null, unread: 0 };
  await db.$transaction(async (tx) => {
    await tx.whatsAppChat.update({ where: { id }, data });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'STATUS_CHANGED',
        entityType: 'WhatsAppChat',
        entityId: id,
        entityLabel: chatName(chat),
        before: { mode: chat.mode, waiting: chat.waitingSince !== null },
        after: { action },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

/** Erases a conversation, for example when the person asks for it. */
export const deleteChat = async (actor: ServiceActor, id: string): Promise<void> => {
  assertCan(actor, 'message.delete');
  const chat = await db.whatsAppChat.findFirst({ where: { id, simulated: false } });
  if (!chat) throw new NotFoundError('Chat');
  await db.$transaction(async (tx) => {
    await tx.whatsAppChat.delete({ where: { id } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'WhatsAppChat',
        entityId: id,
        // The name and number go with the chat.
        entityLabel: 'WhatsApp chat',
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

// ── Trying the bot in the staff area ────────────────────────────────────────

export type SimulatedReply = { text: string; options: Option[]; author: 'BOT' | 'AI' };

const simulatedChat = async (actor: ServiceActor, phone: string | null) => {
  // One practice chat per member of staff, and it can never be a real one.
  const userId = `sim:${actor.id}`;
  const chat = await db.whatsAppChat.upsert({
    where: { userId },
    create: { userId, simulated: true, name: 'Practice' },
    update: {},
  });
  if (phone === chat.phone) return chat;
  const taken = phone ? await db.whatsAppChat.findUnique({ where: { phone } }) : null;
  if (taken && taken.id !== chat.id) {
    throw new ValidationError([
      { path: 'phone', message: 'A real chat already has that number. Use another.' },
    ]);
  }
  return db.whatsAppChat.update({
    where: { id: chat.id },
    data: { phone, guardianId: null, linkedUntil: null, state: {} },
  });
};

/**
 * Runs the real bot without WhatsApp: nothing is sent. On the live site a
 * practice chat has no phone number, so no family's details can be reached
 * through it; in development one may be typed in to test that part too.
 */
export const simulate = async (
  actor: ServiceActor,
  input: unknown,
): Promise<{ replies: SimulatedReply[]; handover: boolean }> => {
  assertCan(actor, 'whatsapp.reply');
  const data = parseWith(simulateSchema, input);
  let phone: string | null = null;
  if (data.phone) {
    if (isProduction) throw new ForbiddenError('Practice chats have no phone number here.');
    phone = toE164(data.phone);
    if (!phone) {
      throw new ValidationError([
        { path: 'phone', message: 'Enter a phone number like 0803 123 4567.' },
      ]);
    }
  }
  const chat = await simulatedChat(actor, phone);
  if (!(await consumeRateLimit('whatsapp-inbound', chat.id)).allowed) {
    throw new PreconditionFailedError('That is a lot of messages. Please wait a few minutes.');
  }
  const { body, isPrivate } = incomingBody(
    { text: data.text, sharedPhone: null, media: null },
    chat.state,
  );
  await db.whatsAppMessage.create({
    data: { chatId: chat.id, author: 'CONTACT', body, isPrivate, status: 'RECEIVED' },
  });
  const { replies, handover } = await answer(
    { ...chat, name: null },
    { text: data.text, optionId: data.optionId, sharedPhone: false, media: null },
  );
  // Nobody is really waiting, and the bot goes on answering.
  await db.whatsAppChat.update({
    where: { id: chat.id },
    data: { mode: 'BOT', waitingSince: null, unread: 0 },
  });
  return {
    replies: replies.map((reply) => ({
      text: reply.text,
      options: reply.options ?? [],
      author: reply.author ?? 'BOT',
    })),
    handover,
  };
};

export const resetSimulation = async (actor: ServiceActor): Promise<void> => {
  assertCan(actor, 'whatsapp.reply');
  await db.whatsAppChat.deleteMany({ where: { userId: `sim:${actor.id}`, simulated: true } });
};
