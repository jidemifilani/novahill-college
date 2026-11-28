import type { ClassLevel, MessageTopic, Stream } from '@/generated/prisma/enums';

/**
 * The choices the public forms show: message topics, class levels, streams,
 * states, alumni offers and reporter roles. They live in this small module so
 * a form page downloads only these, not every label in the app (labels.ts is
 * imported whole by the bundler). `labels.ts` and `validation/values.ts`
 * re-export them, so everything else imports them from there as before.
 */

export const TOPIC_VALUES = ['ADMISSIONS', 'ACADEMICS', 'FEES', 'VISIT', 'GENERAL'] as const;

export const ALUMNI_OFFER_VALUES = [
  'mentoring',
  'talks',
  'internships',
  'donations',
  'events',
] as const;

export const REPORTER_ROLE_VALUES = ['PARENT', 'STUDENT', 'STAFF', 'OTHER'] as const;

export const CLASS_LEVEL_LABEL: Record<ClassLevel, string> = {
  JSS1: 'JSS 1',
  JSS2: 'JSS 2',
  JSS3: 'JSS 3',
  SSS1: 'SSS 1',
  SSS2: 'SSS 2',
  SSS3: 'SSS 3',
};

export const CLASS_LEVELS: ClassLevel[] = ['JSS1', 'JSS2', 'JSS3', 'SSS1', 'SSS2', 'SSS3'];

export const STREAM_LABEL: Record<Stream, string> = {
  GENERAL: 'General',
  SCIENCE: 'Science',
  COMMERCIAL: 'Commercial',
  HUMANITIES: 'Humanities',
};

export const MESSAGE_TOPIC_LABEL: Record<MessageTopic, string> = {
  ADMISSIONS: 'Admissions',
  ACADEMICS: 'Academics',
  FEES: 'Fees and payments',
  VISIT: 'Book a school tour',
  GENERAL: 'Something else',
};

export const NIGERIAN_STATES = [
  'Abia',
  'Adamawa',
  'Akwa Ibom',
  'Anambra',
  'Bauchi',
  'Bayelsa',
  'Benue',
  'Borno',
  'Cross River',
  'Delta',
  'Ebonyi',
  'Edo',
  'Ekiti',
  'Enugu',
  'FCT Abuja',
  'Gombe',
  'Imo',
  'Jigawa',
  'Kaduna',
  'Kano',
  'Katsina',
  'Kebbi',
  'Kogi',
  'Kwara',
  'Lagos',
  'Nasarawa',
  'Niger',
  'Ogun',
  'Ondo',
  'Osun',
  'Oyo',
  'Plateau',
  'Rivers',
  'Sokoto',
  'Taraba',
  'Yobe',
  'Zamfara',
] as const;

export const ALUMNI_OFFER_LABEL = {
  mentoring: 'Mentoring current students',
  talks: 'Careers talks',
  internships: 'Internships or work experience',
  donations: 'Supporting a scholarship or project',
  events: 'Reunions and events',
} as const;

export const REPORTER_ROLE_LABEL = {
  PARENT: 'A parent or guardian',
  STUDENT: 'A student',
  STAFF: 'A member of staff',
  OTHER: 'Someone else',
} as const;
