import 'server-only';

import { db } from '@/lib/db';
import { isProduction, serverEnv } from '@/lib/env';
import { logger } from '@/lib/logger';
import { genericEmail, sendMailOrThrow } from '@/lib/mailer';
import { toE164 } from '@/lib/phone';
import type { NotifyChannel } from '@/generated/prisma/enums';

import { getSchoolProfile } from '../settings-service';

import { renderTemplate, type TemplateKey } from './templates';

/**
 * One way to tell a parent something (recommendations 26 and 27).
 *
 * Email goes to every known address. One instant message goes to the phone:
 * WhatsApp first, then SMS if WhatsApp is switched off or fails (or SMS
 * first, for parents who prefer it). Parents who chose EMAIL get email only.
 * Every attempt is written to notification_logs. Sending never throws: a
 * gateway outage must not undo the action that triggered the message.
 */

export type Recipient = {
  name: string;
  email?: string | null;
  phone?: string | null;
  preferred?: NotifyChannel;
};

export type NotifyOptions = {
  /** `instant` skips email, for callers that already sent their own. */
  channels?: 'all' | 'instant';
  subject?: { type: string; id: string };
};

type Outcome = {
  status: 'SENT' | 'LOGGED' | 'SKIPPED' | 'FAILED';
  providerId?: string;
  error?: string;
};

const whatsappMode = () => serverEnv.WHATSAPP_TRANSPORT ?? (isProduction ? 'off' : 'log');
const smsMode = () => serverEnv.SMS_TRANSPORT ?? (isProduction ? 'off' : 'log');

export const channelStatus = () => ({
  whatsapp: whatsappMode(),
  sms: smsMode(),
  email: serverEnv.MAIL_TRANSPORT,
});

const withTimeout = (ms: number) => AbortSignal.timeout(ms);

const sendWhatsApp = async (
  to: string,
  template: { name: string; params: string[] },
): Promise<Outcome> => {
  const mode = whatsappMode();
  if (mode === 'off') return { status: 'SKIPPED', error: 'WhatsApp is switched off' };
  if (mode === 'log') {
    logger.info('WhatsApp message (log transport)', {
      to,
      template: template.name,
      params: template.params,
    });
    return { status: 'LOGGED' };
  }
  const response = await fetch(
    `https://graph.facebook.com/${serverEnv.WHATSAPP_API_VERSION}/${serverEnv.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${serverEnv.WHATSAPP_TOKEN}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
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
      }),
      signal: withTimeout(8000),
    },
  );
  const body = (await response.json().catch(() => ({}))) as {
    messages?: { id?: string }[];
    error?: { message?: string };
  };
  if (!response.ok)
    return { status: 'FAILED', error: body.error?.message ?? `HTTP ${response.status}` };
  return { status: 'SENT', ...(body.messages?.[0]?.id ? { providerId: body.messages[0].id } : {}) };
};

const sendSms = async (to: string, text: string): Promise<Outcome> => {
  const mode = smsMode();
  if (mode === 'off') return { status: 'SKIPPED', error: 'SMS is switched off' };
  if (mode === 'log') {
    logger.info('SMS (log transport)', { to, text });
    return { status: 'LOGGED' };
  }
  const response = await fetch(`${serverEnv.TERMII_BASE_URL.replace(/\/$/, '')}/api/sms/send`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      api_key: serverEnv.TERMII_API_KEY,
      to: to.replace(/^\+/, ''),
      from: serverEnv.TERMII_SENDER_ID,
      sms: text,
      type: 'plain',
      channel: 'generic',
    }),
    signal: withTimeout(8000),
  });
  const body = (await response.json().catch(() => ({}))) as {
    message_id?: string;
    message?: string;
  };
  if (!response.ok) return { status: 'FAILED', error: body.message ?? `HTTP ${response.status}` };
  return { status: 'SENT', ...(body.message_id ? { providerId: body.message_id } : {}) };
};

const record = async (
  channel: NotifyChannel,
  recipient: string,
  template: TemplateKey,
  outcome: Outcome,
  subject?: { type: string; id: string },
) => {
  await db.notificationLog
    .create({
      data: {
        channel,
        recipient: recipient.slice(0, 255),
        template,
        status: outcome.status,
        subjectType: subject?.type ?? null,
        subjectId: subject?.id ?? null,
        providerId: outcome.providerId?.slice(0, 160) ?? null,
        error: outcome.error?.slice(0, 500) ?? null,
      },
    })
    .catch((error: unknown) => logger.warn('Could not write notification log', { error }));
};

const attempt = async (job: () => Promise<Outcome>): Promise<Outcome> => {
  try {
    return await job();
  } catch (error) {
    return { status: 'FAILED', error: error instanceof Error ? error.message : String(error) };
  }
};

export type NotifyResult = { email?: Outcome; instant?: { channel: NotifyChannel } & Outcome };

export const notify = async (
  recipient: Recipient,
  template: TemplateKey,
  params: Record<string, string>,
  options: NotifyOptions = {},
): Promise<NotifyResult> => {
  const school = await getSchoolProfile();
  const message = renderTemplate(template, { school: school.schoolName, ...params });
  const result: NotifyResult = {};

  if (options.channels !== 'instant' && recipient.email) {
    const email = recipient.email;
    const outcome = await attempt(async () => {
      const mode = await sendMailOrThrow({
        to: email,
        ...genericEmail(
          school.schoolName,
          message.email.subject,
          message.email.lines,
          message.email.action,
        ),
      });
      return { status: mode === 'log' ? 'LOGGED' : 'SENT' } as Outcome;
    });
    result.email = outcome;
    await record('EMAIL', email, template, outcome, options.subject);
  }

  const phone = toE164(recipient.phone);
  if (!phone || recipient.preferred === 'EMAIL') return result;

  const order: NotifyChannel[] =
    recipient.preferred === 'SMS' ? ['SMS', 'WHATSAPP'] : ['WHATSAPP', 'SMS'];
  for (const channel of order) {
    const outcome = await attempt(() =>
      channel === 'WHATSAPP' ? sendWhatsApp(phone, message.whatsapp) : sendSms(phone, message.sms),
    );
    await record(channel, phone, template, outcome, options.subject);
    if (outcome.status === 'SENT' || outcome.status === 'LOGGED') {
      result.instant = { channel, ...outcome };
      break;
    }
  }
  return result;
};

export type NotifyJob = {
  recipient: Recipient;
  params: Record<string, string>;
  subject?: { type: string; id: string };
};

/** Sends to many people with limited parallelism, so a class does not flood a gateway. */
export const notifyMany = async (
  jobs: NotifyJob[],
  template: TemplateKey,
  concurrency = 5,
): Promise<number> => {
  let delivered = 0;
  for (let index = 0; index < jobs.length; index += concurrency) {
    const batch = jobs.slice(index, index + concurrency);
    const results = await Promise.all(
      batch.map((job) =>
        notify(job.recipient, template, job.params, job.subject ? { subject: job.subject } : {}),
      ),
    );
    delivered += results.filter((entry) => entry.email || entry.instant).length;
  }
  return delivered;
};
