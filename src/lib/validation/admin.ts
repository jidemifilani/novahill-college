import { z } from 'zod';

import {
  APPLICATION_STATUS_VALUES,
  NEWS_CATEGORY_VALUES,
  EVENT_CATEGORY_VALUES,
  MESSAGE_STATUS_VALUES,
  STUDENT_STATUS_VALUES,
  FEE_GROUP_VALUES,
  FEE_FREQUENCY_VALUES,
  TERM_VALUES,
} from './values';
export {
  APPLICATION_STATUS_VALUES,
  NEWS_CATEGORY_VALUES,
  EVENT_CATEGORY_VALUES,
  MESSAGE_STATUS_VALUES,
  STUDENT_STATUS_VALUES,
  FEE_GROUP_VALUES,
  FEE_FREQUENCY_VALUES,
  TERM_VALUES,
};

import { ALL_PERMISSION_KEYS, type PermissionKey } from '../rbac/permissions';
import { SCORE_LIMITS } from '../grading';

import {
  emailAddress,
  isoDate,
  localDateTime,
  optionalLocalDateTime,
  optionalPersonName,
  optionalPhone,
  optionalText,
  personName,
  phoneNumber,
  requiredText,
  uuid,
} from './common';
import {
  BLOOD_GROUP_VALUES,
  CLASS_LEVEL_VALUES,
  GENDER_VALUES,
  GENOTYPE_VALUES,
  STREAM_VALUES,
} from './values';

/**
 * Schemas for the staff back office.
 *
 * Every schema's output is also valid input: forms submit the parsed values
 * and the server parses them again, so a transform must be idempotent.
 */

/** A select that may be left empty: '', null or a UUID, always output as UUID or null. */
const optionalUuid = z
  .union([uuid, z.literal(''), z.null()])
  .transform((value) => (value ? value : null));

// ── Admissions ──────────────────────────────────────────────────────────────

export const applicationUpdateSchema = z
  .object({
    status: z.enum(APPLICATION_STATUS_VALUES, 'Choose a status.'),
    note: optionalText(1000),
    examDate: optionalLocalDateTime,
  })
  .refine((value) => value.status !== 'EXAM_SCHEDULED' || Boolean(value.examDate), {
    path: ['examDate'],
    message: 'Set the date and time of the entrance assessment.',
  });

export const enrollSchema = z.object({
  classId: uuid,
});

// ── Messages ────────────────────────────────────────────────────────────────

export const messageUpdateSchema = z.object({
  status: z.enum(MESSAGE_STATUS_VALUES),
  internalNote: optionalText(2000),
});

// ── Website content ─────────────────────────────────────────────────────────

export const newsSchema = z.object({
  title: requiredText('a headline', 160, 6),
  excerpt: requiredText('a short summary', 300, 20),
  body: requiredText('the article', 20_000, 40),
  category: z.enum(NEWS_CATEGORY_VALUES),
  /**
   * "builtin:<key>" or "media:<uuid>"; empty means "match the headline". No
   * transform to null here: the form sends what this schema returns, and the
   * server parses it again, so the result must be valid input too.
   */
  coverImage: z
    .string()
    .trim()
    .max(120)
    .regex(/^(?:builtin:[a-z0-9-]+|media:[0-9a-f-]{36})?$/, 'Choose the cover photo again.')
    .default(''),
  featured: z.boolean().default(false),
  publish: z.boolean().default(false),
});

export const eventSchema = z
  .object({
    title: requiredText('a title', 160, 4),
    summary: requiredText('a summary', 400, 10),
    location: requiredText('a location', 160, 2),
    category: z.enum(EVENT_CATEGORY_VALUES),
    startsAt: localDateTime('the start'),
    endsAt: optionalLocalDateTime,
    allDay: z.boolean().default(false),
    isPublished: z.boolean().default(true),
  })
  .refine((value) => !value.endsAt || value.endsAt >= value.startsAt, {
    path: ['endsAt'],
    message: 'The end must be after the start.',
  });

export const announcementSchema = z.object({
  title: requiredText('a title', 160, 4),
  body: requiredText('the message', 4000, 10),
  classId: optionalUuid,
  pinned: z.boolean().default(false),
  expiresAt: optionalLocalDateTime,
});

// ── Students ────────────────────────────────────────────────────────────────

/** A choice from a fixed list, or blank. */
const optionalChoice = <const T extends readonly [string, ...string[]]>(values: T, label: string) =>
  z
    .union([z.enum(values, `Choose a ${label} from the list.`), z.literal('')])
    .optional()
    .transform((value) => (value ? value : undefined));

const optionalIsoDate = (label: string) =>
  z
    .string()
    .trim()
    .refine(
      (value) =>
        value === '' ||
        (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
          !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime())),
      `Enter ${label} as a full date, or leave it blank.`,
    )
    .optional()
    .transform((value) => (value ? value : undefined));

export const studentSchema = z.object({
  firstName: personName('the first name'),
  middleName: optionalPersonName('the middle name'),
  lastName: personName('the surname'),
  gender: z.enum(GENDER_VALUES, 'Choose a sex.'),
  dateOfBirth: isoDate('the date of birth'),
  classId: optionalUuid,
  status: z.enum(STUDENT_STATUS_VALUES).default('ACTIVE'),
  house: optionalText(32),
  guardianName: requiredText("the guardian's name", 160, 3),
  guardianPhone: phoneNumber,
  guardianEmail: z
    .string()
    .trim()
    .toLowerCase()
    .refine(
      (value) => value === '' || z.email().safeParse(value).success,
      'Enter a valid email, or leave it blank.',
    )
    .transform((value) => (value === '' ? undefined : value))
    .optional(),
  address: optionalText(400),
  // The permanent record: kept for as long as the school exists.
  stateOfOrigin: optionalText(40),
  lga: optionalText(80),
  religion: optionalText(40),
  bloodGroup: optionalChoice(BLOOD_GROUP_VALUES, 'blood group'),
  genotype: optionalChoice(GENOTYPE_VALUES, 'genotype'),
  previousSchool: optionalText(160),
  medicalNotes: optionalText(600),
  leftOn: optionalIsoDate('the date the student left'),
  leavingNote: optionalText(300),
});

// ── Results ─────────────────────────────────────────────────────────────────

const scoreField = (max: number, label: string) =>
  z
    .number()
    .int(`${label} must be a whole number.`)
    .min(0, `${label} cannot be below 0.`)
    .max(max, `${label} is out of ${max}.`)
    .nullable();

export const scoreRowSchema = z.object({
  studentId: uuid,
  ca1: scoreField(SCORE_LIMITS.ca1, 'Test 1'),
  ca2: scoreField(SCORE_LIMITS.ca2, 'Test 2'),
  exam: scoreField(SCORE_LIMITS.exam, 'Exam'),
});

export const scoreSheetSchema = z.object({
  classId: uuid,
  subjectId: uuid,
  termId: uuid,
  rows: z.array(scoreRowSchema).min(1, 'There are no rows to save.').max(80),
});

/**
 * Single cells, as the score sheet saves them while a teacher types. `was` is
 * what the teacher's screen showed before: if the stored score is neither
 * that nor the new value, somebody else changed it and it is not overwritten.
 */
export const scoreChangesSchema = z.object({
  classId: uuid,
  subjectId: uuid,
  termId: uuid,
  changes: z
    .array(
      z
        .object({
          studentId: uuid,
          part: z.enum(['ca1', 'ca2', 'exam']),
          value: z.number().int('Scores are whole numbers.').min(0).nullable(),
          was: z.number().int().nullable(),
        })
        .refine((change) => change.value === null || change.value <= SCORE_LIMITS[change.part], {
          error: 'That score is above the maximum.',
          path: ['value'],
        }),
    )
    .min(1, 'There is nothing to save.')
    .max(240)
    .refine(
      (changes) =>
        new Set(changes.map((change) => `${change.studentId}:${change.part}`)).size ===
        changes.length,
      'The same score appears twice.',
    ),
});

export type ScoreChange = z.output<typeof scoreChangesSchema>['changes'][number];

export const publicationSchema = z.object({
  classId: uuid,
  termId: uuid,
  published: z.boolean(),
});

// ── Academic structure ─────────────────────────────────────────────────────

export const classSchema = z.object({
  level: z.enum(CLASS_LEVEL_VALUES),
  arm: z
    .string()
    .trim()
    .min(1, 'Enter an arm, like Gold.')
    .max(24)
    .regex(/^[A-Za-z0-9 ]+$/, 'Use letters and numbers only.'),
  stream: z.enum(STREAM_VALUES),
  capacity: z
    .number()
    .int()
    .min(5, 'Capacity must be at least 5.')
    .max(80, 'Capacity must be 80 or fewer.'),
  formTeacherId: optionalUuid,
});

export const subjectSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z]{2,6}\d{0,2}$/,
      'Use 2 to 6 letters, optionally followed by digits, like MTH or PHY2.',
    ),
  name: requiredText('a subject name', 80, 3),
  levels: z.array(z.enum(CLASS_LEVEL_VALUES)).min(1, 'Choose at least one class level.'),
  streams: z.array(z.enum(STREAM_VALUES)).default([]),
  isCore: z.boolean().default(false),
});

export const sessionSchema = z
  .object({
    name: z
      .string()
      .trim()
      .regex(/^\d{4}\/\d{4}$/, 'Use the form 2027/2028.'),
    startsOn: isoDate('the start date'),
    endsOn: isoDate('the end date'),
  })
  .refine((value) => value.endsOn > value.startsOn, {
    path: ['endsOn'],
    message: 'The end must be after the start.',
  })
  .refine(
    (value) => {
      const [a, b] = value.name.split('/').map(Number);
      return a !== undefined && b === a + 1;
    },
    { path: ['name'], message: 'The second year must follow the first, like 2027/2028.' },
  );

export const termSchema = z
  .object({
    sessionId: uuid,
    name: z.enum(TERM_VALUES),
    startsOn: isoDate('the start date'),
    endsOn: isoDate('the end date'),
  })
  .refine((value) => value.endsOn > value.startsOn, {
    path: ['endsOn'],
    message: 'The end must be after the start.',
  });

export const assignmentSchema = z.object({
  userId: uuid,
  classId: uuid,
  subjectId: uuid,
});

// ── Staff and roles ─────────────────────────────────────────────────────────

const permissionKey = z
  .string()
  .refine(
    (value): value is PermissionKey => (ALL_PERMISSION_KEYS as string[]).includes(value),
    'Unknown permission.',
  );

export const userCreateSchema = z.object({
  firstName: personName('the first name'),
  lastName: personName('the surname'),
  email: emailAddress,
  phone: optionalPhone,
  jobTitle: optionalText(120),
  roleKeys: z.array(z.string().min(1)).min(1, 'Give the account at least one role.'),
});

export const userUpdateSchema = z.object({
  firstName: personName('the first name'),
  lastName: personName('the surname'),
  phone: optionalPhone,
  jobTitle: optionalText(120),
  status: z.enum(['ACTIVE', 'SUSPENDED']),
});

export const userRolesSchema = z.object({
  roleKeys: z.array(z.string().min(1)).min(1, 'Keep at least one role.'),
});

export const roleSchema = z.object({
  name: requiredText('a role name', 100, 3),
  description: optionalText(500),
  level: z.number().int().min(1, 'Level 0 is reserved for Super Admin.').max(999),
  permissions: z.array(permissionKey).max(ALL_PERMISSION_KEYS.length),
});

export const rolePermissionsSchema = z.object({
  permissions: z.array(permissionKey).max(ALL_PERMISSION_KEYS.length),
});

// ── Fees and settings ───────────────────────────────────────────────────────

export const feeItemSchema = z.object({
  label: requiredText('a fee name', 120, 3),
  group: z.enum(FEE_GROUP_VALUES),
  amount: z
    .string()
    .trim()
    .regex(/^\d{1,3}(,?\d{3})*(\.\d{1,2})?$/, 'Enter an amount in naira, like 85,000.'),
  frequency: z.enum(FEE_FREQUENCY_VALUES),
  note: optionalText(200),
  sortOrder: z.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
});

export const settingsSchema = z.object({
  schoolName: requiredText('the school name', 120, 3),
  shortName: requiredText('a short name', 24, 2),
  motto: requiredText('the motto', 120, 3),
  address: requiredText('the address', 300, 8),
  phone: phoneNumber,
  email: emailAddress,
  principalName: requiredText("the principal's name", 120, 3),
  foundedYear: z.number().int().min(1850).max(2100),
  admissionsOpen: z.boolean(),
  admissionsSession: z
    .string()
    .trim()
    .regex(/^\d{4}\/\d{4}$/, 'Use the form 2027/2028.'),
  studentCount: z.number().int().min(0).max(100_000),
  teacherCount: z.number().int().min(0).max(10_000),
  waecCreditRate: z.number().int().min(0).max(100),
  clubCount: z.number().int().min(0).max(500),
});

export type SettingsInput = z.input<typeof settingsSchema>;
export type NewsInput = z.input<typeof newsSchema>;
export type EventInput = z.input<typeof eventSchema>;
export type AnnouncementInput = z.input<typeof announcementSchema>;
export type StudentInput = z.input<typeof studentSchema>;
export type ClassInput = z.input<typeof classSchema>;
export type SubjectInput = z.input<typeof subjectSchema>;
export type FeeItemInput = z.input<typeof feeItemSchema>;
export type UserCreateInput = z.input<typeof userCreateSchema>;
export type UserUpdateInput = z.input<typeof userUpdateSchema>;
export type RoleInput = z.input<typeof roleSchema>;
export type ApplicationUpdateInput = z.input<typeof applicationUpdateSchema>;
export type MessageUpdateInput = z.input<typeof messageUpdateSchema>;
export type SessionInput = z.input<typeof sessionSchema>;
export type TermInput = z.input<typeof termSchema>;

export type StudentOutput = z.output<typeof studentSchema>;
export type NewsOutput = z.output<typeof newsSchema>;
export type EventOutput = z.output<typeof eventSchema>;
export type AnnouncementOutput = z.output<typeof announcementSchema>;
export type ClassOutput = z.output<typeof classSchema>;
export type SubjectOutput = z.output<typeof subjectSchema>;
export type FeeItemOutput = z.output<typeof feeItemSchema>;
export type SettingsOutput = z.output<typeof settingsSchema>;
export type UserCreateOutput = z.output<typeof userCreateSchema>;
export type UserUpdateOutput = z.output<typeof userUpdateSchema>;
export type RoleOutput = z.output<typeof roleSchema>;
export type ApplicationUpdateOutput = z.output<typeof applicationUpdateSchema>;
export type SessionOutput = z.output<typeof sessionSchema>;
export type TermOutput = z.output<typeof termSchema>;

// ── Operations settings ─────────────────────────────────────────────────────

const optionalUrl = z
  .string()
  .trim()
  .max(300, 'Shorten the link.')
  .refine((value) => value === '' || /^https:\/\/\S+$/.test(value), 'Use a full https:// link.')
  .default('');

const nairaAmount = (label: string) =>
  z
    .number(`Enter ${label} in naira, or 0 for none.`)
    .int(`Enter ${label} in whole naira.`)
    .min(0, `${label} cannot be negative.`)
    .max(10_000_000, `Check ${label}: that is more than ₦10 million.`);

/**
 * School-wide options that are not part of the public profile: data
 * protection, admission fees, bank details, contact channels and the
 * safeguarding lead. Amounts are entered in naira and stored as such; the
 * services convert to kobo.
 */
export const operationsSchema = z.object({
  dpoName: requiredText('the data protection contact', 120, 3),
  dpoEmail: emailAddress,
  applicationRetentionMonths: z
    .number('Enter a number of months.')
    .int()
    .min(6, 'Keep applications for at least 6 months.')
    .max(120, 'Ten years is the maximum.'),
  messageRetentionMonths: z
    .number('Enter a number of months.')
    .int()
    .min(3, 'Keep messages for at least 3 months.')
    .max(120, 'Ten years is the maximum.'),
  applicationFeeNaira: nairaAmount('the application fee'),
  acceptanceFeeNaira: nairaAmount('the acceptance fee'),
  offerAcceptanceDays: z.number().int().min(3, 'Allow at least 3 days.').max(60),
  bankName: z.string().trim().max(80).default(''),
  bankAccountName: z.string().trim().max(120).default(''),
  bankAccountNumber: z
    .string()
    .trim()
    .refine((value) => value === '' || /^\d{10}$/.test(value), 'Use the 10-digit NUBAN.')
    .default(''),
  whatsappNumber: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || /^\+?[0-9][0-9 ]{9,17}$/.test(value),
      'Enter the number in international form, like +234 803 123 4567.',
    )
    .default(''),
  tourVideoUrl: optionalUrl.refine(
    (value) =>
      value === '' ||
      /^https:\/\/(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)[\w-]{6,}/.test(value),
    'Paste a YouTube link, like https://www.youtube.com/watch?v=…',
  ),
  safeguardingLeadName: z.string().trim().max(120).default(''),
  safeguardingEmail: z
    .string()
    .trim()
    .toLowerCase()
    .refine(
      (value) => value === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
      'Enter an email address.',
    )
    .default(''),
});

export type OperationsInput = z.input<typeof operationsSchema>;
export type OperationsOutput = z.output<typeof operationsSchema>;

// ── Entrance-assessment sessions ────────────────────────────────────────────

export const assessmentSlotSchema = z.object({
  startsAt: localDateTime('the start'),
  durationMinutes: z.number('Enter the length in minutes.').int().min(30).max(480),
  location: requiredText('the venue', 160, 3),
  capacity: z.number('Enter how many children can sit it.').int().min(1).max(500),
  entryLevels: z.array(z.enum(CLASS_LEVEL_VALUES)).max(6),
  isOpen: z.boolean(),
});

export type AssessmentSlotInput = z.input<typeof assessmentSlotSchema>;
export type AssessmentSlotOutput = z.output<typeof assessmentSlotSchema>;

// ── Report-card remarks, ratings and attendance ─────────────────────────────

const rating = z
  .union([z.number().int().min(1).max(5), z.null()])
  .optional()
  .transform((value) => value ?? null);

const days = z
  .union([z.number().int().min(0, 'Days cannot be negative.').max(200), z.null()])
  .optional()
  .transform((value) => value ?? null);

export const remarksRowSchema = z
  .object({
    studentId: uuid,
    teacherRemark: optionalText(600),
    principalRemark: optionalText(600),
    ratings: z.record(z.string().max(24), rating).optional(),
    daysOpened: days,
    daysPresent: days,
  })
  .refine(
    (row) =>
      row.daysOpened === null || row.daysPresent === null || row.daysPresent <= row.daysOpened,
    { path: ['daysPresent'], message: 'Days present cannot be more than days the school opened.' },
  );

export const remarksSheetSchema = z.object({
  classId: uuid,
  termId: uuid,
  rows: z.array(remarksRowSchema).min(1).max(80),
});
