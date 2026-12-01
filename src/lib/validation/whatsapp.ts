import { z } from 'zod';

/**
 * WhatsApp settings and staff replies, shared by the staff area and the
 * server. Secret fields are write-only: left blank, the saved value is kept.
 */

const secret = (pattern: RegExp, message: string, max = 600) =>
  z
    .string()
    .trim()
    .max(max, 'That is too long to be right. Copy it again.')
    .refine((value) => value === '' || pattern.test(value), message)
    .default('');

export const whatsAppSettingsSchema = z.object({
  enabled: z.boolean(),
  phoneNumberId: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || /^\d{6,24}$/.test(value),
      'The phone number ID is a long number with no spaces. It is not the phone number itself.',
    )
    .default(''),
  accessToken: secret(/^[A-Za-z0-9_-]{40,}$/, 'An access token is one long line starting EAA.'),
  appSecret: secret(/^[0-9a-f]{32}$/i, 'The app secret is 32 letters and digits.', 64),
  removeKeys: z.boolean().default(false),
  /** Off: every message waits for a member of staff. */
  botEnabled: z.boolean(),
  welcome: z.string().trim().max(500, 'Keep it to 500 characters or fewer.'),
  aiEnabled: z.boolean(),
  aiKey: secret(/^sk-ant-[A-Za-z0-9_-]{20,}$/, 'A Claude API key starts sk-ant-.', 300),
  removeAiKey: z.boolean().default(false),
  aiDailyLimit: z.coerce
    .number('Enter a number.')
    .int('Enter a whole number.')
    .min(1, 'Enter at least 1.')
    .max(5000, 'Enter 5000 or fewer.'),
  currentPassword: z.string().min(1, 'Enter your password to save WhatsApp settings.').max(200),
});

export type WhatsAppSettingsInput = z.input<typeof whatsAppSettingsSchema>;
export type WhatsAppSettingsOutput = z.output<typeof whatsAppSettingsSchema>;

export const staffReplySchema = z.object({
  text: z.string().trim().min(1, 'Type a reply.').max(4000, 'Keep it to 4000 characters or fewer.'),
});

export const chatActionSchema = z.object({
  action: z.enum(['take', 'release', 'read', 'unlink']),
});

export const simulateSchema = z.object({
  text: z.string().trim().max(1000, 'Keep it to 1000 characters or fewer.').default(''),
  optionId: z.string().max(200).nullable().default(null),
  /** Development only: pretend the message came from this phone number. */
  phone: z.string().trim().max(32).default(''),
});
