import { z } from 'zod';

import { CLASS_LEVEL_VALUES, STREAM_VALUES, GENDER_VALUES, TOPIC_VALUES } from './values';
export { CLASS_LEVEL_VALUES, STREAM_VALUES, GENDER_VALUES, TOPIC_VALUES };

import {
  emailAddress,
  honeypot,
  isoDate,
  optionalPersonName,
  optionalText,
  personName,
  phoneNumber,
  optionalPhone,
  requiredText,
} from './common';

/** Schemas for the public website: admissions, status checker, contact form. */

/** Applicants are accepted from 8 to 20 years old on the day they apply. */
const ageOn = (dob: string, today: Date): number => {
  const birth = new Date(`${dob}T00:00:00Z`);
  let age = today.getUTCFullYear() - birth.getUTCFullYear();
  const beforeBirthday =
    today.getUTCMonth() < birth.getUTCMonth() ||
    (today.getUTCMonth() === birth.getUTCMonth() && today.getUTCDate() < birth.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
};

export const applicationSchema = z
  .object({
    entryLevel: z.enum(CLASS_LEVEL_VALUES, 'Choose the class your child is applying for.'),
    preferredStream: z.enum(STREAM_VALUES, 'Choose a stream.'),
    firstName: personName("the applicant's first name"),
    middleName: optionalPersonName("the applicant's middle name"),
    lastName: personName("the applicant's surname"),
    gender: z.enum(GENDER_VALUES, 'Choose the applicant’s sex.'),
    dateOfBirth: isoDate('the date of birth'),
    previousSchool: requiredText('the current or previous school', 160, 3),
    lastClassCompleted: optionalText(40),
    guardianName: requiredText("the parent or guardian's full name", 160, 3),
    guardianRelationship: requiredText('your relationship to the applicant', 40),
    guardianPhone: phoneNumber,
    guardianEmail: emailAddress,
    address: requiredText('your home address', 400, 8),
    stateOfOrigin: optionalText(40),
    medicalNotes: optionalText(1000),
    howHeard: optionalText(80),
    consent: z.literal(true, 'Please confirm that the details are correct before you submit.'),
    website: honeypot,
  })
  .superRefine((value, ctx) => {
    const age = ageOn(value.dateOfBirth, new Date());
    if (age < 8 || age > 20) {
      ctx.addIssue({
        code: 'custom',
        path: ['dateOfBirth'],
        message: 'Check the date of birth. Applicants are usually between 8 and 20 years old.',
      });
    }
    const senior = value.entryLevel.startsWith('SSS');
    if (senior && value.preferredStream === 'GENERAL') {
      ctx.addIssue({
        code: 'custom',
        path: ['preferredStream'],
        message: 'Senior secondary applicants choose Science, Commercial or Humanities.',
      });
    }
    if (!senior && value.preferredStream !== 'GENERAL') {
      ctx.addIssue({
        code: 'custom',
        path: ['preferredStream'],
        message: 'Junior secondary has one general curriculum, so choose General.',
      });
    }
  });

export type ApplicationInput = z.input<typeof applicationSchema>;
export type ApplicationData = z.output<typeof applicationSchema>;

export const applicationStatusQuerySchema = z.object({
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^NHC-\d{2}-\d{5}$/,
      'Enter the reference from your confirmation email, like NHC-27-00042.',
    ),
  guardianEmail: emailAddress,
});

export type ApplicationStatusQuery = z.input<typeof applicationStatusQuerySchema>;

export const contactSchema = z.object({
  name: personName('your name'),
  email: emailAddress,
  phone: optionalPhone,
  topic: z.enum(TOPIC_VALUES, 'Choose what your message is about.'),
  subject: requiredText('a subject', 160, 3),
  body: requiredText('your message', 5000, 20),
  website: honeypot,
});

export type ContactInput = z.input<typeof contactSchema>;
