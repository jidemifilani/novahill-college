import { z } from 'zod';

import { isoDate, optionalText, uuid } from './common';

/** Invoices, payments and reminders. Amounts are entered in naira. */

export const PAYMENT_METHOD_VALUES = ['BANK_TRANSFER', 'CASH', 'POS'] as const;

const optionalClass = z
  .union([uuid, z.literal(''), z.null()])
  .transform((value) => (value ? value : null));

export const issueInvoicesSchema = z.object({
  termId: uuid,
  classId: optionalClass,
  dueDate: isoDate('the due date'),
});

export const voidInvoiceSchema = z.object({
  reason: z.string().trim().min(5, 'Say why the invoice is cancelled.').max(300),
});

export const manualPaymentSchema = z.object({
  invoiceId: uuid,
  amountNaira: z
    .number('Enter the amount in naira.')
    .positive('Enter an amount above zero.')
    .max(50_000_000, 'Check the amount.')
    .refine((value) => Number.isInteger(value * 100), 'Use at most two decimal places.'),
  method: z.enum(PAYMENT_METHOD_VALUES, 'Choose how it was paid.'),
  providerReference: optionalText(120),
  paidOn: isoDate('the payment date'),
  note: optionalText(300),
});

export const feePaymentSchema = z.object({
  invoiceId: uuid,
  /** Leave out to pay the whole balance. */
  amountNaira: z
    .number()
    .min(1000, 'The smallest online payment is ₦1,000, or the full balance if it is less.')
    .max(50_000_000)
    .optional(),
  /** Which enabled provider to pay through; the first one when left out. */
  provider: z.enum(['paystack', 'flutterwave', 'simulator']).optional(),
});

export const remindersSchema = z.object({ termId: uuid, classId: optionalClass });

export type IssueInvoicesInput = z.input<typeof issueInvoicesSchema>;
export type ManualPaymentInput = z.input<typeof manualPaymentSchema>;
export type ManualPaymentOutput = z.output<typeof manualPaymentSchema>;
