import 'server-only';

import { createHash } from 'node:crypto';

import { serverEnv } from '../env';
import { logger } from '../logger';
import { sendMail } from '../mailer';
import { consumeRateLimit } from '../rate-limit';

/**
 * Error monitoring without a third-party SDK (recommendation 9).
 *
 * Every unhandled server error is logged. When ERROR_WEBHOOK_URL or
 * ERROR_ALERT_EMAIL is set, the first occurrence of each distinct error in a
 * 15-minute window is also pushed there, so staff hear about a broken page
 * before a parent reports it. Messages carry the route and error text only:
 * never request bodies, cookies or personal data.
 *
 * A hosted service such as Sentry adds stack grouping and release tracking.
 * It is outside the CLAUDE.md stack, so it is left as an opt-in upgrade.
 */

export type ErrorContext = {
  path?: string | undefined;
  method?: string | undefined;
  kind?: string | undefined;
  requestId?: string | undefined;
  digest?: string | undefined;
};

const signatureOf = (error: unknown, context: ErrorContext): string => {
  const name = error instanceof Error ? error.name : 'NonError';
  const message = error instanceof Error ? error.message : String(error);
  // Numbers and ids vary between occurrences of the same bug; group them.
  const normalised = message.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ':id').replace(/\d+/g, 'N');
  return createHash('sha256')
    .update(`${name}|${normalised}|${context.path ?? ''}`)
    .digest('hex')
    .slice(0, 24);
};

const summarise = (error: unknown, context: ErrorContext): string => {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  const where = [context.method, context.path].filter(Boolean).join(' ') || 'unknown route';
  const extra = [
    context.kind ? `kind ${context.kind}` : null,
    context.requestId ? `request ${context.requestId}` : null,
    context.digest ? `digest ${context.digest}` : null,
  ]
    .filter(Boolean)
    .join(', ');
  return `Server error on ${where}${extra ? ` (${extra})` : ''}\n${message.slice(0, 800)}`;
};

const postWebhook = async (url: string, text: string): Promise<void> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      // `text` for Slack, Teams and Google Chat; `content` for Discord.
      body: JSON.stringify({ text, content: text }),
      signal: controller.signal,
    });
    if (!response.ok) logger.warn('Error webhook rejected the alert', { status: response.status });
  } finally {
    clearTimeout(timer);
  }
};

export const reportError = async (error: unknown, context: ErrorContext = {}): Promise<void> => {
  logger.error('Unhandled server error', {
    ...context,
    error: error instanceof Error ? { name: error.name, message: error.message } : error,
    stack: error instanceof Error ? error.stack : undefined,
  });

  if (!serverEnv.ERROR_WEBHOOK_URL && !serverEnv.ERROR_ALERT_EMAIL) return;

  try {
    const signature = signatureOf(error, context);
    const gate = await consumeRateLimit('error-alert', signature);
    if (!gate.allowed) return;

    const text = summarise(error, context);
    const jobs: Promise<unknown>[] = [];
    if (serverEnv.ERROR_WEBHOOK_URL) jobs.push(postWebhook(serverEnv.ERROR_WEBHOOK_URL, text));
    if (serverEnv.ERROR_ALERT_EMAIL) {
      jobs.push(
        sendMail({
          to: serverEnv.ERROR_ALERT_EMAIL,
          subject: `[${serverEnv.APP_URL}] Server error ${signature.slice(0, 8)}`,
          text: `${text}\n\nFurther occurrences in the next 15 minutes are logged but not emailed.`,
        }),
      );
    }
    await Promise.allSettled(jobs);
  } catch (alertError) {
    // Reporting must never throw into the request that failed.
    logger.error('Could not deliver error alert', { alertError });
  }
};
