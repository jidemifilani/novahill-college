import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Merges class names, de-duplicating conflicting Tailwind utilities. */
export const cn = (...inputs: ClassValue[]): string => twMerge(clsx(inputs));

const COMBINING_MARKS = /[̀-ͯ]/g;

/** ASCII slug. Yoruba and accented letters degrade to their base letter. */
export const slugify = (input: string): string =>
  input
    .normalize('NFKD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160);

export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

export const initials = (first: string, last: string): string =>
  `${first.charAt(0)}${last.charAt(0)}`.toUpperCase() || '?';

export const pluralize = (count: number, singular: string, plural = `${singular}s`): string =>
  count === 1 ? singular : plural;

const SCHOOL_TZ = 'Africa/Lagos';

const toDate = (value: Date | string | null | undefined): Date | null => {
  if (!value) return null;
  const date = typeof value === 'string' ? new Date(value) : value;
  return Number.isNaN(date.getTime()) ? null : date;
};

export const formatDate = (value: Date | string | null | undefined): string => {
  const date = toDate(value);
  return date
    ? new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeZone: SCHOOL_TZ }).format(date)
    : '-';
};

export const formatDateLong = (value: Date | string | null | undefined): string => {
  const date = toDate(value);
  return date
    ? new Intl.DateTimeFormat('en-NG', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: SCHOOL_TZ,
      }).format(date)
    : '-';
};

export const formatDateTime = (value: Date | string | null | undefined): string => {
  const date = toDate(value);
  return date
    ? new Intl.DateTimeFormat('en-NG', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: SCHOOL_TZ,
      }).format(date)
    : '-';
};

export const formatTime = (value: Date | string | null | undefined): string => {
  const date = toDate(value);
  return date
    ? new Intl.DateTimeFormat('en-NG', { timeStyle: 'short', timeZone: SCHOOL_TZ }).format(date)
    : '-';
};

/** Day and short month for calendar chips, e.g. { day: "14", month: "Mar" }. */
export const dateChip = (value: Date | string): { day: string; month: string } => {
  const date = toDate(value) ?? new Date();
  return {
    day: new Intl.DateTimeFormat('en-NG', { day: 'numeric', timeZone: SCHOOL_TZ }).format(date),
    month: new Intl.DateTimeFormat('en-NG', { month: 'short', timeZone: SCHOOL_TZ }).format(date),
  };
};

export const formatNumber = (value: number): string => new Intl.NumberFormat('en-NG').format(value);

/** Splits stored plain text into paragraphs on blank lines. */
export const paragraphs = (body: string): string[] =>
  body
    .split(/\r?\n\s*\r?\n/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
