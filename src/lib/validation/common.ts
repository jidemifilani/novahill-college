import { z } from 'zod';

/**
 * Building blocks shared by every schema. Client and server import the same
 * definitions (CLAUDE.md section 6), so a form can never accept what the API
 * rejects or the other way round.
 */

/** Letters in any script (Yoruba, Igbo and Hausa diacritics included), spaces, hyphens, apostrophes. */
const NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u;

export const personName = (label: string) =>
  z
    .string()
    .trim()
    .min(2, `Enter ${label} (at least 2 letters).`)
    .max(80, `Shorten ${label} to 80 characters or fewer.`)
    .regex(NAME_PATTERN, `Use letters only in ${label}.`);

export const optionalPersonName = (label: string) =>
  z
    .string()
    .trim()
    .max(80, `Shorten ${label} to 80 characters or fewer.`)
    .refine((value) => value === '' || NAME_PATTERN.test(value), `Use letters only in ${label}.`)
    .transform((value) => (value === '' ? undefined : value))
    .optional();

export const emailAddress = z
  .string()
  .trim()
  .toLowerCase()
  .max(255, 'Shorten the email address.')
  .pipe(z.email('Enter an email address like name@example.com.'));

/** Nigerian and international numbers: digits, spaces, brackets, hyphens, optional +. */
export const phoneNumber = z
  .string()
  .trim()
  .regex(
    /^\+?[0-9][0-9 ()-]{6,19}$/,
    'Enter a phone number like 0803 123 4567 or +234 803 123 4567.',
  );

export const optionalPhone = z
  .string()
  .trim()
  .refine(
    (value) => value === '' || /^\+?[0-9][0-9 ()-]{6,19}$/.test(value),
    'Enter a valid phone number, or leave it blank.',
  )
  .transform((value) => (value === '' ? undefined : value))
  .optional();

export const requiredText = (label: string, max: number, min = 1) =>
  z
    .string()
    .trim()
    .min(min, min > 1 ? `Enter at least ${min} characters for ${label}.` : `Enter ${label}.`)
    .max(max, `Shorten ${label} to ${max} characters or fewer.`);

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Shorten this to ${max} characters or fewer.`)
    .transform((value) => (value === '' ? undefined : value))
    .optional();

/** YYYY-MM-DD from <input type="date">. */
export const isoDate = (label: string) =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, `Enter ${label} as a full date.`)
    .refine(
      (value) => !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime()),
      `Enter a real date for ${label}.`,
    );

/** YYYY-MM-DDTHH:mm from <input type="datetime-local">, read as Lagos time. */
export const localDateTime = (label: string) =>
  z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, `Enter a date and time for ${label}.`);

export const optionalLocalDateTime = z
  .string()
  .refine(
    (value) => value === '' || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value),
    'Enter a date and time, or leave it blank.',
  )
  .transform((value) => (value === '' ? undefined : value))
  .optional();

export const uuid = z.uuid('That reference is not valid.');

/** Honeypot: real people never see or fill this field. */
export const honeypot = z
  .string()
  .max(0, 'Please leave this field empty.')
  .optional()
  .or(z.literal(''));

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(20),
  q: z.string().trim().max(120).optional(),
});
