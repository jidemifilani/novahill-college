/**
 * The school runs on West Africa Time (UTC+1, no daylight saving). Form inputs
 * carry wall-clock values; these helpers convert them without depending on the
 * server's own timezone.
 */

const LAGOS_OFFSET = '+01:00';
const LAGOS_OFFSET_MS = 60 * 60 * 1000;

/** "2026-12-04T10:00" (Lagos wall clock) -> Date. */
export const lagosLocalToDate = (value: string): Date => new Date(`${value}:00${LAGOS_OFFSET}`);

/** Date -> "2026-12-04T10:00" in Lagos wall clock, for datetime-local inputs. */
export const dateToLagosLocal = (date: Date | string | null | undefined): string => {
  if (!date) return '';
  const value = typeof date === 'string' ? new Date(date) : date;
  return new Date(value.getTime() + LAGOS_OFFSET_MS).toISOString().slice(0, 16);
};

/** "2026-12-04" -> Date at UTC midnight, matching Postgres DATE columns. */
export const isoDateToDate = (value: string): Date => new Date(`${value}T00:00:00Z`);

/** Date column -> "2026-12-04" for date inputs. */
export const dateToIso = (date: Date | string | null | undefined): string => {
  if (!date) return '';
  return (typeof date === 'string' ? new Date(date) : date).toISOString().slice(0, 10);
};
