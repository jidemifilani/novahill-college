import 'server-only';

import { z } from 'zod';

import { PreconditionFailedError } from '@/lib/api/errors';
import { serverEnv } from '@/lib/env';
import { logger } from '@/lib/logger';
import { enforceRateLimit } from '@/lib/rate-limit';
import { assertCan } from '@/lib/rbac/guard';
import { addressFields, type Address, type OutgoingBody } from '@/lib/whatsapp/messages';

import type { ServiceActor } from '../types';

import { getWhatsAppConfig, rememberNumber, type WhatsAppConnection } from './config';

/** Calls to the WhatsApp Cloud API. Nothing else in the project talks to Meta. */

export type SendOutcome = {
  status: 'SENT' | 'LOGGED' | 'SKIPPED' | 'FAILED';
  providerId?: string;
  error?: string;
};

const TIMEOUT_MS = 8000;

const responseSchema = z.object({
  messages: z.array(z.object({ id: z.string().optional() })).optional(),
  error: z.object({ message: z.string().optional(), code: z.number().optional() }).optional(),
});

const post = async (
  connection: Extract<WhatsAppConnection, { mode: 'cloud' }>,
  body: Record<string, unknown>,
): Promise<SendOutcome> => {
  const response = await fetch(
    `https://graph.facebook.com/${serverEnv.WHATSAPP_API_VERSION}/${connection.phoneNumberId}/messages`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${connection.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ messaging_product: 'whatsapp', ...body }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    },
  );
  const parsed = responseSchema.safeParse(await response.json().catch(() => ({})));
  const data = parsed.success ? parsed.data : {};
  if (!response.ok)
    return { status: 'FAILED', error: data.error?.message ?? `HTTP ${response.status}` };
  const id = data.messages?.[0]?.id;
  return { status: 'SENT', ...(id ? { providerId: id } : {}) };
};

const attempt = async (job: () => Promise<SendOutcome>): Promise<SendOutcome> => {
  try {
    return await job();
  } catch (error) {
    return { status: 'FAILED', error: error instanceof Error ? error.message : String(error) };
  }
};

/** A business-initiated message: only wording Meta has approved may be sent this way. */
export const sendTemplate = async (
  to: string,
  template: { name: string; params: string[] },
): Promise<SendOutcome> => {
  const { connection } = await getWhatsAppConfig();
  if (connection.mode === 'off') return { status: 'SKIPPED', error: 'WhatsApp is switched off' };
  if (connection.mode === 'log') {
    logger.info('WhatsApp message (log transport)', {
      to,
      template: template.name,
      params: template.params,
    });
    return { status: 'LOGGED' };
  }
  return post(connection, {
    to: to.replace(/^\+/, ''),
    type: 'template',
    template: {
      name: template.name,
      language: { code: serverEnv.WHATSAPP_TEMPLATE_LANGUAGE },
      ...(template.params.length
        ? {
            components: [
              {
                type: 'body',
                parameters: template.params.map((text) => ({ type: 'text', text })),
              },
            ],
          }
        : {}),
    },
  });
};

/** A reply inside the 24 hours after someone wrote. Never throws. */
export const sendChatMessage = async (
  address: Address,
  message: OutgoingBody,
): Promise<SendOutcome> => {
  const { connection } = await getWhatsAppConfig();
  if (connection.mode === 'off') return { status: 'SKIPPED', error: 'WhatsApp is switched off' };
  if (connection.mode === 'log') return { status: 'LOGGED' };
  return attempt(() =>
    post(connection, {
      recipient_type: 'individual',
      ...addressFields(address),
      ...message,
    }),
  );
};

/** Blue ticks and "typing…" while the answer is prepared. A nicety: failures are ignored. */
export const showTyping = async (providerId: string): Promise<void> => {
  const { connection } = await getWhatsAppConfig();
  if (connection.mode !== 'cloud') return;
  await attempt(() =>
    post(connection, {
      status: 'read',
      message_id: providerId,
      typing_indicator: { type: 'text' },
    }),
  );
};

const numberSchema = z.object({
  display_phone_number: z.string().optional(),
  verified_name: z.string().optional(),
  quality_rating: z.string().optional(),
  error: z.object({ message: z.string().optional() }).optional(),
});

/** Asks Meta which number the saved keys belong to. Sends nothing to anyone. */
export const testConnection = async (actor: ServiceActor) => {
  assertCan(actor, 'whatsapp.configure');
  await enforceRateLimit('payment-test', `whatsapp:${actor.id}`);
  const { connection } = await getWhatsAppConfig();
  if (connection.mode !== 'cloud') {
    throw new PreconditionFailedError('Save the keys and switch WhatsApp on first.');
  }
  let data: z.infer<typeof numberSchema>;
  let ok = false;
  try {
    const response = await fetch(
      `https://graph.facebook.com/${serverEnv.WHATSAPP_API_VERSION}/${connection.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`,
      {
        headers: { authorization: `Bearer ${connection.token}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    ok = response.ok;
    data = numberSchema.parse(await response.json().catch(() => ({})));
  } catch {
    throw new PreconditionFailedError('Meta could not be reached. Try again in a minute.');
  }
  if (!ok || !data.display_phone_number) {
    throw new PreconditionFailedError(
      `Meta did not accept these keys: ${data.error?.message ?? 'no reason given'}`.slice(0, 300),
    );
  }
  const found = {
    displayPhone: data.display_phone_number,
    verifiedName: data.verified_name ?? '',
  };
  await rememberNumber(actor, found);
  return { ...found, quality: data.quality_rating ?? null };
};
