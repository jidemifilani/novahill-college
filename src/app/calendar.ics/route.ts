import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { getSchoolProfile } from '@/server/settings-service';

/**
 * The school calendar as an iCalendar feed (recommendation 42). Parents
 * subscribe once on their phone, and term dates, holidays and events stay up
 * to date by themselves.
 */

export const dynamic = 'force-dynamic';

const escapeText = (value: string) =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');

const stamp = (date: Date) =>
  date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

/** All-day events are stored at Lagos midnight; the calendar date is the Lagos date. */
const lagosDay = (date: Date) =>
  new Date(date.getTime() + 60 * 60 * 1000).toISOString().slice(0, 10).replace(/-/g, '');

/** RFC 5545 lines are folded at 75 octets. */
const fold = (line: string) => {
  const parts: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    parts.push(rest.slice(0, 74));
    rest = ` ${rest.slice(74)}`;
  }
  parts.push(rest);
  return parts.join('\r\n');
};

export const GET = async () => {
  const [school, events] = await Promise.all([
    getSchoolProfile(),
    db.event.findMany({
      where: {
        isPublished: true,
        deletedAt: null,
        startsAt: { gte: new Date(Date.now() - 180 * 86_400_000) },
      },
      orderBy: { startsAt: 'asc' },
    }),
  ]);
  const host = new URL(serverEnv.APP_URL).host;
  const base = serverEnv.APP_URL.replace(/\/$/, '');

  const eventLines = events.flatMap((event) => {
    const hour = 3_600_000;
    const end = event.endsAt ?? new Date(event.startsAt.getTime() + (event.allDay ? 24 * hour : hour));
    const timing = event.allDay
      ? [
          `DTSTART;VALUE=DATE:${lagosDay(event.startsAt)}`,
          `DTEND;VALUE=DATE:${lagosDay(new Date(Math.max(end.getTime(), event.startsAt.getTime() + 24 * hour)))}`,
        ]
      : [`DTSTART:${stamp(event.startsAt)}`, `DTEND:${stamp(end)}`];
    return [
      'BEGIN:VEVENT',
      `UID:${event.id}@${host}`,
      `DTSTAMP:${stamp(event.updatedAt)}`,
      ...timing,
      `SUMMARY:${escapeText(event.title)}`,
      `DESCRIPTION:${escapeText(event.summary)}`,
      `LOCATION:${escapeText(event.location)}`,
      `URL:${base}/events`,
      'END:VEVENT',
    ];
  });

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${escapeText(school.schoolName)}//School calendar//EN`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(school.schoolName)}`,
    'X-WR-TIMEZONE:Africa/Lagos',
    'REFRESH-INTERVAL;VALUE=DURATION:PT12H',
    ...eventLines,
    'END:VCALENDAR',
  ];

  return new Response(`${lines.map(fold).join('\r\n')}\r\n`, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="school-calendar.ics"',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
