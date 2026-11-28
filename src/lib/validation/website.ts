import { z } from 'zod';

import { optionalText, requiredText } from './common';

/** Gallery, testimonials and exam results, shared by staff forms and services. */

const optionalDate = z
  .string()
  .refine((value) => value === '' || /^\d{4}-\d{2}-\d{2}$/.test(value), 'Enter a full date.')
  .transform((value) => (value === '' ? null : value))
  .optional();

export const albumSchema = z.object({
  title: requiredText('a title', 160, 3),
  description: optionalText(1000),
  eventDate: optionalDate,
  isPublished: z.boolean(),
});

export const photoUpdateSchema = z.object({
  altText: requiredText('a description of the photo', 200, 5),
  caption: optionalText(300),
  credit: optionalText(200),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
});

export const testimonialSchema = z.object({
  quote: requiredText('the quote', 600, 20),
  name: requiredText('the name', 120, 2),
  role: requiredText('who they are, e.g. Parent of an SSS 2 student', 120, 3),
  consentConfirmed: z.literal(true, 'Only publish words the person has agreed to share.'),
  isPublished: z.boolean(),
  sortOrder: z.number().int().min(0).max(1000).default(0),
});

export const EXAMS = ['WAEC', 'NECO', 'BECE'] as const;
export type ExamName = (typeof EXAMS)[number];

export const examResultSchema = z
  .object({
    year: z.number('Enter the year.').int().min(1990).max(2100),
    exam: z.enum(EXAMS, 'Choose the exam.'),
    candidates: z.number('Enter how many sat it.').int().min(1).max(10_000),
    fiveCreditsWithCore: z.number('Enter the number.').int().min(0).max(10_000),
    distinctions: z
      .union([z.number().int().min(0).max(10_000), z.null()])
      .optional()
      .transform((value) => value ?? null),
    note: optionalText(300),
    isPublished: z.boolean(),
  })
  .refine((value) => value.fiveCreditsWithCore <= value.candidates, {
    path: ['fiveCreditsWithCore'],
    message: 'This cannot be more than the number of candidates.',
  });

export type AlbumInput = z.input<typeof albumSchema>;
export type AlbumOutput = z.output<typeof albumSchema>;
export type TestimonialInput = z.input<typeof testimonialSchema>;
export type TestimonialOutput = z.output<typeof testimonialSchema>;
export type ExamResultInput = z.input<typeof examResultSchema>;
export type ExamResultOutput = z.output<typeof examResultSchema>;
