/**
 * Enum value lists shared by forms and schemas. Deliberately free of Zod, so a
 * form can render its select options without pulling the validator into the
 * page's first download (see components/forms/lazy-resolver.ts).
 */

export const CLASS_LEVEL_VALUES = ['JSS1', 'JSS2', 'JSS3', 'SSS1', 'SSS2', 'SSS3'] as const;
export const STREAM_VALUES = ['GENERAL', 'SCIENCE', 'COMMERCIAL', 'HUMANITIES'] as const;
export const GENDER_VALUES = ['FEMALE', 'MALE'] as const;
export const TOPIC_VALUES = ['ADMISSIONS', 'ACADEMICS', 'FEES', 'VISIT', 'GENERAL'] as const;
export const APPLICATION_STATUS_VALUES = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'EXAM_SCHEDULED',
  'OFFERED',
  'ADMITTED',
  'DECLINED',
  'WITHDRAWN',
] as const;
export const NEWS_CATEGORY_VALUES = [
  'ACADEMICS',
  'SPORTS',
  'ARTS',
  'COMMUNITY',
  'ANNOUNCEMENT',
] as const;
export const EVENT_CATEGORY_VALUES = [
  'ACADEMIC',
  'SPORTS',
  'CULTURAL',
  'PARENTS',
  'HOLIDAY',
  'ADMISSIONS',
] as const;
export const MESSAGE_STATUS_VALUES = ['NEW', 'READ', 'RESOLVED'] as const;
export const STUDENT_STATUS_VALUES = ['ACTIVE', 'SUSPENDED', 'GRADUATED', 'WITHDRAWN'] as const;
export const FEE_GROUP_VALUES = ['ALL', 'JUNIOR', 'SENIOR'] as const;
export const FEE_FREQUENCY_VALUES = ['PER_TERM', 'PER_SESSION', 'ONE_TIME'] as const;
export const TERM_VALUES = ['FIRST', 'SECOND', 'THIRD'] as const;
export const BLOOD_GROUP_VALUES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export const GENOTYPE_VALUES = ['AA', 'AS', 'AC', 'SS', 'SC'] as const;

// Careers, alumni and safeguarding.
export const JOB_TYPE_VALUES = ['FULL_TIME', 'PART_TIME', 'CONTRACT'] as const;
export const JOB_STATUS_VALUES = ['DRAFT', 'OPEN', 'CLOSED'] as const;
export const JOB_APPLICATION_STATUS_VALUES = [
  'NEW',
  'SHORTLISTED',
  'INTERVIEW',
  'OFFERED',
  'REJECTED',
  'WITHDRAWN',
] as const;
export const ALUMNI_OFFER_VALUES = [
  'mentoring',
  'talks',
  'internships',
  'donations',
  'events',
] as const;
export const REPORTER_ROLE_VALUES = ['PARENT', 'STUDENT', 'STAFF', 'OTHER'] as const;
export const CONCERN_STATUS_VALUES = ['NEW', 'ACKNOWLEDGED', 'IN_PROGRESS', 'CLOSED'] as const;

// Clubs meet on school days and Saturdays.
export const WEEKDAY_VALUES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;
