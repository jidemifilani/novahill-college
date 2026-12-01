import { after, NextResponse, type NextRequest } from 'next/server';

import { safeEqual } from '@/lib/auth/tokens';
import { logger } from '@/lib/logger';
import { reportError } from '@/lib/monitoring/error-reporter';
import { readWebhook, verifySignature } from '@/lib/whatsapp/incoming';
import { applyStatus, receiveMessage } from '@/server/whatsapp/chats';
import { getWhatsAppConfig, webhookVerifyToken } from '@/server/whatsapp/config';

/** An AI answer can take half a minute, and a busy chat waits its turn. */
export const maxDuration = 120;

/** Meta calls this once, when the webhook is connected in its dashboard. */
export const GET = (request: NextRequest) => {
  const params = request.nextUrl.searchParams;
  const token = params.get('hub.verify_token') ?? '';
  const challenge = params.get('hub.challenge') ?? '';
  if (
    params.get('hub.mode') !== 'subscribe' ||
    !safeEqual(token, webhookVerifyToken()) ||
    !/^\w{1,200}$/.test(challenge)
  ) {
    return new NextResponse(null, { status: 403 });
  }
  return new NextResponse(challenge, { headers: { 'content-type': 'text/plain' } });
};

/**
 * Messages and delivery reports from WhatsApp. No CSRF token: the request
 * comes from Meta, and its HMAC-SHA256 signature over the raw body is the
 * proof. It is answered at once and handled afterwards, because Meta sends a
 * message again when an answer takes long; a message is only handled once.
 */
export const POST = async (request: NextRequest) => {
  const config = await getWhatsAppConfig();
  if (!config.appSecret || config.connection.mode === 'off') {
    return new NextResponse(null, { status: 404 });
  }
  const raw = await request.text();
  if (
    raw.length > 1_000_000 ||
    !verifySignature(raw, request.headers.get('x-hub-signature-256'), config.appSecret)
  ) {
    logger.warn('WhatsApp webhook with a bad signature was ignored');
    return new NextResponse(null, { status: 401 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const events = readWebhook(body, config.phoneNumberId);
  after(async () => {
    for (const job of [
      ...events.statuses.map((status) => () => applyStatus(status)),
      ...events.messages.map((message) => () => receiveMessage(message)),
    ]) {
      try {
        await job();
      } catch (error) {
        void reportError(error, {
          path: '/api/webhooks/whatsapp',
          method: 'POST',
          kind: 'webhook',
        });
      }
    }
  });
  return new NextResponse(null, { status: 200 });
};
