import { createHmac, timingSafeEqual } from 'node:crypto';

import { z } from 'zod';

import { toE164 } from '@/lib/phone';

/**
 * Reading what Meta posts to the webhook. Pure functions, and forgiving: an
 * unknown kind of message or a missing optional field is skipped or described,
 * never an error, because Meta retries anything that is not answered with 200.
 *
 * Since 2026 a person is identified by a business-scoped id (`user_id`), and
 * their phone number is only included when WhatsApp lets the school see it.
 */

/** Proof the request came from Meta: HMAC-SHA256 of the raw body under the app secret. */
export const verifySignature = (
  rawBody: string,
  header: string | null,
  appSecret: string,
): boolean => {
  if (!header?.startsWith('sha256=') || !appSecret) return false;
  const given = Buffer.from(header.slice(7), 'hex');
  const expected = createHmac('sha256', appSecret).update(rawBody, 'utf8').digest();
  return given.length === expected.length && timingSafeEqual(given, expected);
};

const text = z.string().max(20_000);
const messageSchema = z.object({
  id: z.string().min(1).max(160),
  timestamp: z.union([z.string(), z.number()]).optional(),
  type: z.string().max(40),
  from: z.string().max(40).optional(),
  from_user_id: z.string().max(160).optional(),
  group_id: z.string().optional(),
  text: z.object({ body: text }).optional(),
  button: z.object({ text: text.optional(), payload: text.optional() }).optional(),
  interactive: z
    .object({
      type: z.string(),
      button_reply: z.object({ id: text, title: text }).optional(),
      list_reply: z.object({ id: text, title: text }).optional(),
    })
    .optional(),
  contacts: z
    .array(
      z.object({
        origin: z.string().optional(),
        phones: z.array(z.object({ phone: text.optional(), wa_id: text.optional() })).optional(),
      }),
    )
    .optional(),
});

const valueSchema = z.object({
  metadata: z.object({ phone_number_id: z.string() }).optional(),
  contacts: z
    .array(
      z.object({
        profile: z.object({ name: text.optional() }).optional(),
        wa_id: z.string().optional(),
        user_id: z.string().optional(),
      }),
    )
    .optional(),
  messages: z.array(z.unknown()).optional(),
  statuses: z.array(z.unknown()).optional(),
});

const statusSchema = z.object({
  id: z.string().min(1).max(160),
  status: z.string().max(20),
  errors: z.array(z.object({ title: text.optional(), message: text.optional() })).optional(),
});

const bodySchema = z.object({
  object: z.literal('whatsapp_business_account'),
  entry: z
    .array(
      z.object({
        changes: z.array(z.object({ field: z.string(), value: z.unknown() })),
      }),
    )
    .max(200),
});

export type IncomingMessage = {
  id: string;
  phone: string | null;
  userId: string | null;
  name: string | null;
  sentAt: Date;
  /** What they typed, or the label of what they tapped. */
  text: string;
  /** The id of the button or list row they tapped. */
  optionId: string | null;
  /** Their own number, shared with WhatsApp's "share my number" button. */
  sharedPhone: string | null;
  /** A photo, voice note, sticker and so on, which the bot cannot read. */
  media: string | null;
};

export type StatusUpdate = {
  id: string;
  status: 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
  error: string | null;
};

export type WebhookEvents = { messages: IncomingMessage[]; statuses: StatusUpdate[] };

const STATUSES: Record<string, StatusUpdate['status']> = {
  sent: 'SENT',
  delivered: 'DELIVERED',
  read: 'READ',
  played: 'READ',
  failed: 'FAILED',
};

/** Meta sends phone numbers as digits with no plus sign. */
const asPhone = (digits: string | undefined) =>
  digits && /^\d{7,15}$/.test(digits) ? toE164(`+${digits}`) : null;

const readMessage = (
  raw: unknown,
  contacts: z.infer<typeof valueSchema>['contacts'],
): IncomingMessage | null => {
  const parsed = messageSchema.safeParse(raw);
  if (!parsed.success) return null;
  const message = parsed.data;
  // The bot talks to people one to one; it stays quiet in groups.
  if (message.group_id) return null;
  const contact =
    contacts?.find(
      (entry) =>
        (entry.user_id && entry.user_id === message.from_user_id) ||
        (entry.wa_id && entry.wa_id === message.from),
    ) ?? contacts?.[0];
  const phone = asPhone(message.from);
  const userId = message.from_user_id ?? contact?.user_id ?? null;
  if (!phone && !userId) return null;

  const seconds = Number(message.timestamp);
  const base: IncomingMessage = {
    id: message.id,
    phone,
    userId,
    name: contact?.profile?.name?.trim().slice(0, 120) || null,
    sentAt: Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000) : new Date(),
    text: '',
    optionId: null,
    sharedPhone: null,
    media: null,
  };
  switch (message.type) {
    case 'text':
      return { ...base, text: message.text?.body.trim() ?? '' };
    case 'button':
      return { ...base, text: message.button?.text ?? message.button?.payload ?? '' };
    case 'interactive': {
      const reply = message.interactive?.button_reply ?? message.interactive?.list_reply;
      return reply
        ? { ...base, text: reply.title, optionId: reply.id.slice(0, 200) }
        : { ...base, media: 'message' };
    }
    case 'contacts': {
      // Only a number sent with the "share my number" button is the sender's
      // own. A contact card from the address book could be anyone's.
      const own = message.contacts?.find((entry) => entry.origin === 'contact_request');
      const number = own?.phones?.map((entry) => asPhone(entry.wa_id)).find(Boolean) ?? null;
      return number ? { ...base, text: '', sharedPhone: number } : { ...base, media: 'contact' };
    }
    case 'reaction':
    case 'system':
    case 'unsupported':
      return null;
    default:
      return { ...base, media: message.type.replace(/[^a-z]/g, '') || 'message' };
  }
};

/** Everything in a webhook call meant for this phone number. */
export const readWebhook = (body: unknown, phoneNumberId: string | null): WebhookEvents => {
  const events: WebhookEvents = { messages: [], statuses: [] };
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return events;
  for (const change of parsed.data.entry.flatMap((entry) => entry.changes)) {
    if (change.field !== 'messages') continue;
    const value = valueSchema.safeParse(change.value);
    if (!value.success) continue;
    // One Meta app can serve several numbers; only this school's are ours.
    if (phoneNumberId && value.data.metadata?.phone_number_id !== phoneNumberId) continue;
    for (const raw of value.data.messages ?? []) {
      const message = readMessage(raw, value.data.contacts);
      if (message) events.messages.push(message);
    }
    for (const raw of value.data.statuses ?? []) {
      const status = statusSchema.safeParse(raw);
      const known = status.success ? STATUSES[status.data.status] : undefined;
      if (!status.success || !known) continue;
      const error = status.data.errors?.[0];
      events.statuses.push({
        id: status.data.id,
        status: known,
        error: (error?.message ?? error?.title)?.slice(0, 500) ?? null,
      });
    }
  }
  return events;
};
