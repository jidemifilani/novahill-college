import { z } from 'zod';

import {
  emailAddress,
  honeypot,
  optionalPhone,
  optionalText,
  personName,
  phoneNumber,
  requiredText,
} from './common';
import {
  ALUMNI_OFFER_VALUES,
  CONCERN_STATUS_VALUES,
  JOB_APPLICATION_STATUS_VALUES,
  JOB_STATUS_VALUES,
  JOB_TYPE_VALUES,
  REPORTER_ROLE_VALUES,
} from './values';

/**
 * Careers, alumni and safeguarding (recommendations 52, 53, 56): the public
 * forms and the staff forms, shared by browser and server.
 */

const optionalDate = z
  .string()
  .refine((value) => value === '' || /^\d{4}-\d{2}-\d{2}$/.test(value), 'Enter a full date.')
  .transform((value) => (value === '' ? null : value))
  .optional();

/**
 * Checkboxes arrive as true/false from JSON and "yes"/"on" from multipart
 * forms; a box left out of the request means no.
 */
const yes = z
  .union([z.boolean(), z.literal('yes'), z.literal('on'), z.literal('')])
  .optional()
  .transform((value) => value === true || value === 'yes' || value === 'on');

// ── Careers ─────────────────────────────────────────────────────────────────

export const jobPostingSchema = z.object({
  title: requiredText('the job title', 120, 3),
  department: requiredText('the department', 80, 2),
  type: z.enum(JOB_TYPE_VALUES, 'Choose full time, part time or contract.'),
  summary: requiredText('a one-line summary', 300, 20),
  description: requiredText('the job description', 8000, 50),
  requirements: requiredText('the requirements', 4000, 20),
  salaryNote: optionalText(160),
  closesOn: optionalDate,
  status: z.enum(JOB_STATUS_VALUES),
});

/** The fields of a job application; the CV arrives as a file beside them. */
export const jobApplicationSchema = z.object({
  firstName: personName('your first name'),
  lastName: personName('your surname'),
  email: emailAddress,
  phone: phoneNumber,
  qualification: requiredText('your highest qualification', 200, 3),
  experienceYears: z.coerce
    .number('Enter your years of teaching or work experience.')
    .int('Use a whole number of years.')
    .min(0, 'Years of experience cannot be negative.')
    .max(60, 'Check the number of years.'),
  coverNote: requiredText('a short cover note', 4000, 50),
  consent: yes.refine(
    (value) => value,
    'Please agree that we may keep your application to consider you for this post.',
  ),
  website: honeypot,
});

export const jobApplicationUpdateSchema = z.object({
  status: z.enum(JOB_APPLICATION_STATUS_VALUES),
  staffNotes: optionalText(2000),
});

// ── Alumni ──────────────────────────────────────────────────────────────────

const thisYear = new Date().getUTCFullYear();

export const alumniRegistrationSchema = z.object({
  firstName: personName('your first name'),
  lastName: personName('your surname'),
  email: emailAddress,
  phone: optionalPhone,
  graduationYear: z.coerce
    .number('Enter the year you left the school.')
    .int('Enter a year, like 2015.')
    .min(1950, 'Enter a year from 1950 on.')
    .max(thisYear + 1, 'Enter the year you left the school.'),
  lastClass: optionalText(64),
  occupation: optionalText(120),
  city: optionalText(80),
  story: optionalText(1500),
  storyConsent: yes,
  offers: z.array(z.enum(ALUMNI_OFFER_VALUES)).max(ALUMNI_OFFER_VALUES.length).default([]),
  contactConsent: yes.refine(
    (value) => value,
    'Please agree that the school may contact you, or we cannot keep your details.',
  ),
  website: honeypot,
});

export const alumniReviewSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'PENDING']),
  storyPublished: z.boolean(),
});

// ── Safeguarding ────────────────────────────────────────────────────────────

export const safeguardingConcernSchema = z
  .object({
    reporterRole: z.enum(REPORTER_ROLE_VALUES, 'Tell us who you are, roughly.'),
    anonymous: yes,
    reporterName: optionalText(160),
    reporterContact: optionalText(255),
    aboutName: optionalText(160),
    concern: requiredText('what happened or what worries you', 6000, 20),
    urgent: yes,
    website: honeypot,
  })
  .superRefine((value, context) => {
    if (!value.anonymous && !value.reporterContact) {
      context.addIssue({
        code: 'custom',
        path: ['reporterContact'],
        message:
          'Give a phone number or email so the safeguarding lead can reply, or tick "Report anonymously".',
      });
    }
  });

export const concernUpdateSchema = z.object({
  status: z.enum(CONCERN_STATUS_VALUES),
  actionNotes: optionalText(20_000),
});

export type JobPostingInput = z.input<typeof jobPostingSchema>;
export type JobPostingOutput = z.output<typeof jobPostingSchema>;
export type JobApplicationInput = z.input<typeof jobApplicationSchema>;
export type AlumniRegistrationInput = z.input<typeof alumniRegistrationSchema>;
export type SafeguardingConcernInput = z.input<typeof safeguardingConcernSchema>;
