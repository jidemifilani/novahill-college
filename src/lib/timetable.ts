/**
 * The school day. Change the bell times here; every timetable, the portal
 * and the parent view read them from this one place.
 */

export const SCHOOL_DAYS = [
  [1, 'Monday'],
  [2, 'Tuesday'],
  [3, 'Wednesday'],
  [4, 'Thursday'],
  [5, 'Friday'],
] as const;

export const PERIODS = [
  { period: 1, starts: '08:00', ends: '08:40' },
  { period: 2, starts: '08:40', ends: '09:20' },
  { period: 3, starts: '09:20', ends: '10:00' },
  { period: 4, starts: '10:00', ends: '10:40' },
  { period: 5, starts: '11:00', ends: '11:40' },
  { period: 6, starts: '11:40', ends: '12:20' },
  { period: 7, starts: '12:20', ends: '13:00' },
  { period: 8, starts: '13:40', ends: '14:20' },
] as const;

/** Breaks sit between periods; shown in the grid but never scheduled. */
export const BREAKS = [
  { after: 4, label: 'Short break', starts: '10:40', ends: '11:00' },
  { after: 7, label: 'Lunch', starts: '13:00', ends: '13:40' },
] as const;
