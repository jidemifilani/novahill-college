import { z } from 'zod';

import { emailAddress, optionalText, personName, requiredText, uuid } from './common';

/**
 * Result-checker PINs: the school sets a price, a parent pays online (or at
 * the bursary) and gets a 12-digit PIN that opens one student's report card
 * for one term. Shared by the forms and the API.
 */

export const PIN_LENGTH = 12;

/** Spaces, dashes and dots are how people copy PINs: keep the digits only. */
export const normalizePin = (value: string): string => value.replace(/[\s.\-–—]/g, '');

/** 1234-5678-9012: easier to read aloud and type than twelve digits in a row. */
export const formatPin = (pin: string): string =>
  pin.replace(/^(\d{4})(\d{4})(\d{4})$/, '$1-$2-$3');

const provider = z.enum(['paystack', 'flutterwave', 'simulator']).optional();

const admissionNumber = z
  .string()
  .trim()
  .toUpperCase()
  .min(3, 'Enter the admission number, for example NHC/2024/0042.')
  .max(32, 'Check the admission number.');

export const resultPinSettingsSchema = z.object({
  required: z.boolean(),
  priceNaira: z
    .number('Enter the price in naira.')
    .int('Use whole naira.')
    .min(0, 'The price cannot be negative.')
    .max(50_000, 'Check the price: it is above ₦50,000.'),
  maxUses: z
    .number('Enter how many times a PIN can be used.')
    .int('Use a whole number.')
    .min(1, 'A PIN must work at least once.')
    .max(20, 'Allow 20 uses or fewer.'),
  /** A free PIN for every student whose school fees for the term are paid in full. */
  freeWithFullFees: z.boolean().default(false),
});

export const feesPaidPinsSchema = z.object({ termId: uuid });

export const resultPinPurchaseSchema = z.object({
  admissionNumber,
  lastName: personName("the student's surname"),
  termId: uuid,
  payerName: requiredText('your name', 160, 2),
  payerEmail: emailAddress,
  provider,
});

export const parentResultPinSchema = z.object({ studentId: uuid, termId: uuid, provider });

export const resultCheckSchema = z.object({
  admissionNumber,
  termId: uuid,
  pin: z
    .string()
    .transform(normalizePin)
    .pipe(z.string().regex(/^\d{12}$/, 'Enter the 12-digit PIN, for example 1234-5678-9012.')),
});

export const issueResultPinSchema = z.object({
  admissionNumber,
  termId: uuid,
  note: optionalText(200),
});

export const revokeResultPinSchema = z.object({
  reason: z.string().trim().min(5, 'Say why the PIN is cancelled.').max(300),
});

export type ResultPinSettings = z.output<typeof resultPinSettingsSchema>;
export type ResultPinPurchaseInput = z.input<typeof resultPinPurchaseSchema>;
export type ResultCheckInput = z.input<typeof resultCheckSchema>;
export type IssueResultPinInput = z.input<typeof issueResultPinSchema>;
