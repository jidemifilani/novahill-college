import { z } from 'zod';

import { KEY_PATTERNS, keyMode } from '@/lib/payments/providers';

/**
 * Online payment settings, shared by the admin form and the service. Secret
 * fields are write-only: left blank, the saved value is kept.
 */

const key = (pattern: RegExp, message: string) =>
  z
    .string()
    .trim()
    .max(200)
    .refine((value) => value === '' || pattern.test(value), message)
    .default('');

const providerFields = {
  enabled: z.boolean(),
  /** Delete the saved keys for this provider (and switch it off). */
  removeKeys: z.boolean().default(false),
};

export const paymentSettingsSchema = z
  .object({
    paystack: z.object({
      ...providerFields,
      publicKey: key(
        KEY_PATTERNS.paystackPublic,
        'A Paystack public key starts pk_test_ or pk_live_.',
      ),
      secretKey: key(
        KEY_PATTERNS.paystackSecret,
        'A Paystack secret key starts sk_test_ or sk_live_.',
      ),
    }),
    flutterwave: z.object({
      ...providerFields,
      publicKey: key(
        KEY_PATTERNS.flutterwavePublic,
        'A Flutterwave public key looks like FLWPUBK_TEST-…-X or FLWPUBK-…-X.',
      ),
      secretKey: key(
        KEY_PATTERNS.flutterwaveSecret,
        'A Flutterwave secret key looks like FLWSECK_TEST-…-X or FLWSECK-…-X.',
      ),
      secretHash: z
        .string()
        .trim()
        .max(100)
        .refine(
          (value) => value === '' || value.length >= 12,
          'Use at least 12 characters, the same as the secret hash in your Flutterwave webhook settings.',
        )
        .default(''),
    }),
    currentPassword: z.string().min(1, 'Enter your password to save payment settings.').max(200),
  })
  .superRefine((value, context) => {
    // A test public key with a live secret key (or the reverse) never works.
    for (const provider of ['paystack', 'flutterwave'] as const) {
      const { publicKey, secretKey } = value[provider];
      if (publicKey && secretKey && keyMode(publicKey) !== keyMode(secretKey)) {
        context.addIssue({
          code: 'custom',
          path: [provider, 'publicKey'],
          message: 'The public and secret keys must both be test keys or both be live keys.',
        });
      }
    }
  });

export const paymentTestSchema = z.object({ provider: z.enum(['paystack', 'flutterwave']) });

export type PaymentSettingsInput = z.input<typeof paymentSettingsSchema>;
export type PaymentSettingsOutput = z.output<typeof paymentSettingsSchema>;
