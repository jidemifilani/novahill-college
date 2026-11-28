import type {
  ApplicationStatus,
  ClassLevel,
  EventCategory,
  FeeFrequency,
  FeeGroup,
  MessageStatus,
  NewsCategory,
  TermName,
} from '@/generated/prisma/enums';

export {
  ALUMNI_OFFER_LABEL,
  CLASS_LEVEL_LABEL,
  CLASS_LEVELS,
  MESSAGE_TOPIC_LABEL,
  NIGERIAN_STATES,
  REPORTER_ROLE_LABEL,
  STREAM_LABEL,
} from './form-options';

/**
 * Human labels for database enums. Plain objects (no server imports) so client
 * components can use them too. `Record<Enum, string>` makes the compiler flag a
 * missing label the moment an enum value is added.
 */

export const isSeniorLevel = (level: ClassLevel): boolean => level.startsWith('SSS');

export const TERM_LABEL: Record<TermName, string> = {
  FIRST: 'First term',
  SECOND: 'Second term',
  THIRD: 'Third term',
};

export const APPLICATION_STATUS_LABEL: Record<ApplicationStatus, string> = {
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under review',
  EXAM_SCHEDULED: 'Entrance exam scheduled',
  OFFERED: 'Offer made',
  ADMITTED: 'Admitted',
  DECLINED: 'Not offered a place',
  WITHDRAWN: 'Withdrawn',
};

/** What a parent sees for each status on the public status checker. */
export const APPLICATION_STATUS_GUIDANCE: Record<ApplicationStatus, string> = {
  SUBMITTED:
    'We have your application. The admissions team usually begins a review within five working days.',
  UNDER_REVIEW:
    'The admissions team is reviewing your documents. We will contact you if anything is missing.',
  EXAM_SCHEDULED:
    'Your child is invited to sit the entrance assessment. Check the date below and bring a pencil, an eraser and a ruler.',
  OFFERED:
    'Congratulations, a place has been offered. Watch your email for the offer letter and the acceptance steps.',
  ADMITTED:
    'Welcome to the school. Your child is enrolled and will receive portal sign-in details at resumption.',
  DECLINED:
    'We could not offer a place this time. You are welcome to apply again for the next intake.',
  WITHDRAWN: 'This application was withdrawn. Contact admissions if that is unexpected.',
};

/** Allowed moves. Anything else is rejected by the service. */
export const APPLICATION_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  SUBMITTED: ['UNDER_REVIEW', 'DECLINED', 'WITHDRAWN'],
  UNDER_REVIEW: ['EXAM_SCHEDULED', 'OFFERED', 'DECLINED', 'WITHDRAWN'],
  EXAM_SCHEDULED: ['OFFERED', 'DECLINED', 'WITHDRAWN'],
  OFFERED: ['ADMITTED', 'DECLINED', 'WITHDRAWN'],
  ADMITTED: [],
  DECLINED: ['UNDER_REVIEW'],
  WITHDRAWN: ['UNDER_REVIEW'],
};

export const MESSAGE_STATUS_LABEL: Record<MessageStatus, string> = {
  NEW: 'New',
  READ: 'Read',
  RESOLVED: 'Resolved',
};

export const NEWS_CATEGORY_LABEL: Record<NewsCategory, string> = {
  ACADEMICS: 'Academics',
  SPORTS: 'Sports',
  ARTS: 'Arts & culture',
  COMMUNITY: 'Community',
  ANNOUNCEMENT: 'Announcement',
};

export const EVENT_CATEGORY_LABEL: Record<EventCategory, string> = {
  ACADEMIC: 'Academic',
  SPORTS: 'Sports',
  CULTURAL: 'Cultural',
  PARENTS: 'Parents',
  HOLIDAY: 'Holiday',
  ADMISSIONS: 'Admissions',
};

export const FEE_GROUP_LABEL: Record<FeeGroup, string> = {
  ALL: 'All students',
  JUNIOR: 'Junior secondary (JSS)',
  SENIOR: 'Senior secondary (SSS)',
};

export const FEE_FREQUENCY_LABEL: Record<FeeFrequency, string> = {
  PER_TERM: 'per term',
  PER_SESSION: 'per session',
  ONE_TIME: 'one-off',
};

export const JOB_TYPE_LABEL = {
  FULL_TIME: 'Full time',
  PART_TIME: 'Part time',
  CONTRACT: 'Contract',
} as const;

export const JOB_STATUS_LABEL = { DRAFT: 'Draft', OPEN: 'Open', CLOSED: 'Closed' } as const;

export const JOB_APPLICATION_STATUS_LABEL = {
  NEW: 'New',
  SHORTLISTED: 'Shortlisted',
  INTERVIEW: 'Interview',
  OFFERED: 'Offered',
  REJECTED: 'Not taken forward',
  WITHDRAWN: 'Withdrawn',
} as const;

export const CONCERN_STATUS_LABEL = {
  NEW: 'New',
  ACKNOWLEDGED: 'Acknowledged',
  IN_PROGRESS: 'Being dealt with',
  CLOSED: 'Closed',
} as const;
