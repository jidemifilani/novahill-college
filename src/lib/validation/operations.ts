import { z } from 'zod';

import { optionalText, phoneNumber, requiredText, uuid } from './common';
import { CLASS_LEVEL_VALUES, WEEKDAY_VALUES } from './values';

/**
 * Bus routes, pickup authorisations and clubs (recommendations 54, 55, 57),
 * shared by the forms and the services.
 */

const clock = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, `Enter ${label} as a 24-hour time, like 06:45.`);

const optionalDate = z
  .string()
  .refine((value) => value === '' || /^\d{4}-\d{2}-\d{2}$/.test(value), 'Enter a full date.')
  .transform((value) => (value === '' ? null : value))
  .optional();

// ── Bus routes ──────────────────────────────────────────────────────────────

export const busStopSchema = z.object({
  id: z.union([uuid, z.literal('')]).optional(),
  name: requiredText('the stop name', 120, 2),
  landmark: optionalText(200),
  pickupTime: clock('the morning pick-up time'),
  dropoffTime: clock('the afternoon drop-off time'),
});

export const busRouteSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{1,16}$/, 'Use a short code of letters and numbers, like R1.'),
  name: requiredText('the route name', 120, 3),
  description: optionalText(500),
  morningDeparts: clock('the morning departure'),
  afternoonDeparts: clock('the afternoon departure'),
  feePerTermNaira: z
    .number('Enter the fee per term in naira.')
    .int('Use whole naira.')
    .min(0, 'The fee cannot be negative.')
    .max(2_000_000, 'Check the fee.'),
  seats: z
    .number('Enter the number of seats.')
    .int('Use a whole number.')
    .min(1, 'A bus needs at least one seat.')
    .max(120, 'Check the number of seats.'),
  driverName: optionalText(120),
  driverPhone: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || /^\+?[0-9][0-9 ()-]{6,19}$/.test(value),
      'Enter a valid phone number, or leave it blank.',
    )
    .transform((value) => (value === '' ? undefined : value))
    .optional(),
  isActive: z.boolean(),
  stops: z.array(busStopSchema).min(1, 'Add at least one stop.').max(30, 'Use 30 stops or fewer.'),
});

export const riderSchema = z.object({
  admissionNumber: z
    .string()
    .trim()
    .toUpperCase()
    .min(3, 'Enter the admission number.')
    .max(32, 'Check the admission number.'),
  stopId: uuid,
});

// ── Pickup ──────────────────────────────────────────────────────────────────

export const pickupContactSchema = z.object({
  fullName: requiredText('their full name', 160, 3),
  relationship: requiredText('how they are related, e.g. Aunt or Family driver', 60, 2),
  phone: phoneNumber,
  idNote: optionalText(160),
  validUntil: optionalDate,
});

// ── Clubs ───────────────────────────────────────────────────────────────────

export const clubSchema = z.object({
  name: requiredText('the club name', 120, 3),
  description: requiredText('a short description', 600, 20),
  meetingDay: z.enum(WEEKDAY_VALUES, 'Choose the meeting day.'),
  meetingTime: requiredText('the meeting time, e.g. 2:30 to 3:30 pm', 40, 3),
  venue: optionalText(80),
  patronName: optionalText(120),
  levels: z.array(z.enum(CLASS_LEVEL_VALUES)).max(CLASS_LEVEL_VALUES.length),
  capacity: z
    .number()
    .int('Use a whole number.')
    .min(1, 'Allow at least one member, or leave it blank.')
    .max(500, 'Check the number.')
    .nullable(),
  isOpen: z.boolean(),
  isActive: z.boolean(),
});

export type BusRouteInput = z.input<typeof busRouteSchema>;
export type BusRouteOutput = z.output<typeof busRouteSchema>;
export type PickupContactInput = z.input<typeof pickupContactSchema>;
export type ClubInput = z.input<typeof clubSchema>;
export type ClubOutput = z.output<typeof clubSchema>;
