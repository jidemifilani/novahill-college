import 'server-only';

import { fillTokens } from '@/lib/content/fields';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import {
  CLASS_LEVELS,
  CLASS_LEVEL_LABEL,
  FEE_FREQUENCY_LABEL,
  FEE_GROUP_LABEL,
} from '@/lib/labels';
import { formatNaira } from '@/lib/money';
import { formatDate, formatDateTime } from '@/lib/utils';
import { clip } from '@/lib/whatsapp/text';

import { listActiveFees } from '../fee-service';
import { getOperations } from '../operations-service';
import { getSchoolProfile } from '../settings-service';
import { contentTokens, getPageContent } from '../site-content';
import { getContentSettings } from '../site-settings';
import { listPublicRoutes } from '../transport-service';

/**
 * The public facts the bot answers from: exactly what the website shows, from
 * the same settings, pages and tables, so an edit there changes the bot too.
 * Nothing about any student or family is ever read here.
 */

export const siteUrl = (path: string) => `${serverEnv.APP_URL.replace(/\/$/, '')}${path}`;

export const loadFacts = async () => {
  const now = new Date();
  const [school, ops, settings, admissions, contact, studentLife, academics] = await Promise.all([
    getSchoolProfile(),
    getOperations(),
    getContentSettings(),
    getPageContent('admissions'),
    getPageContent('contact'),
    getPageContent('studentLife'),
    getPageContent('academics'),
  ]);
  const [fees, events, slots, news, routes] = await Promise.all([
    listActiveFees(),
    db.event.findMany({
      where: {
        deletedAt: null,
        isPublished: true,
        OR: [{ startsAt: { gte: now } }, { endsAt: { gte: now } }],
      },
      orderBy: { startsAt: 'asc' },
      take: 8,
      select: { title: true, startsAt: true, endsAt: true, allDay: true, location: true },
    }),
    db.assessmentSlot.findMany({
      where: { isOpen: true, startsAt: { gt: now } },
      orderBy: { startsAt: 'asc' },
      take: 5,
      select: { startsAt: true, location: true, entryLevels: true },
    }),
    db.newsPost.findMany({
      where: { deletedAt: null, status: 'PUBLISHED', publishedAt: { lte: now } },
      orderBy: { publishedAt: 'desc' },
      take: 3,
      select: { title: true, slug: true, publishedAt: true },
    }),
    listPublicRoutes(),
  ]);
  const tokens = contentTokens(school);
  const fill = (value: string) => fillTokens(value, tokens);
  return {
    school,
    ops,
    demo: settings.visibility === 'demo',
    fill,
    admissions,
    contact,
    studentLife,
    academics,
    fees,
    events,
    slots,
    news,
    routes,
  };
};

export type Facts = Awaited<ReturnType<typeof loadFacts>>;

// ── Answers from the menu ───────────────────────────────────────────────────

const eventDay = (event: Facts['events'][number]) =>
  event.endsAt && formatDate(event.endsAt) !== formatDate(event.startsAt)
    ? `${formatDate(event.startsAt)} to ${formatDate(event.endsAt)}`
    : event.allDay
      ? formatDate(event.startsAt)
      : formatDateTime(event.startsAt);

export const answers = {
  admissions: ({ admissions, school, fill }: Facts) =>
    [
      `*Admission into ${school.schoolName}*`,
      school.admissionsOpen
        ? `Applications for ${school.admissionsSession} are open.`
        : `Applications for ${school.admissionsSession} are closed at the moment. You can still ask us to let you know when they open.`,
      '',
      ...admissions.steps.items.map(
        (step, index) => `${index + 1}. *${fill(step.title)}:* ${fill(step.body)}`,
      ),
      '',
      '*Bring to the assessment:*',
      ...admissions.requirements.items.map((item) => `• ${fill(item)}`),
      '',
      siteUrl('/admissions'),
    ].join('\n'),

  apply: ({ school }: Facts) =>
    school.admissionsOpen
      ? `The online application for ${school.admissionsSession} takes about ten minutes. Keep the reference number it gives you.\n\n${siteUrl('/admissions/apply')}`
      : `Applications for ${school.admissionsSession} are closed at the moment. Please ask the school office about places.`,

  dates: ({ slots }: Facts) =>
    slots.length === 0
      ? 'No entrance assessment is open for booking at the moment. New dates are added to the admissions page as soon as they are set, or a member of staff can help.'
      : [
          '*Next entrance assessments*',
          ...slots.map(
            (slot) =>
              `• ${formatDateTime(slot.startsAt)}, ${slot.location}${
                slot.entryLevels.length > 0 && slot.entryLevels.length < CLASS_LEVELS.length
                  ? ` (${slot.entryLevels.map((level) => CLASS_LEVEL_LABEL[level]).join(', ')})`
                  : ''
              }`,
          ),
          '',
          'Apply first; you then choose your date online.',
        ].join('\n'),

  fees: ({ fees, admissions, fill }: Facts) => {
    if (fees.length === 0) {
      return 'The fee schedule is not published at the moment. Please ask the school office.';
    }
    const groups = new Map<string, string[]>();
    for (const fee of fees) {
      const label = FEE_GROUP_LABEL[fee.group];
      const line = `• ${fee.label}: ${formatNaira(fee.amountKobo)} (${FEE_FREQUENCY_LABEL[fee.frequency].toLowerCase()})${fee.note ? `. ${fee.note}` : ''}`;
      groups.set(label, [...(groups.get(label) ?? []), line]);
    }
    return [
      '*School fees*',
      ...[...groups].flatMap(([label, lines]) => ['', `*${label}*`, ...lines]),
      '',
      fill(admissions.fees.intro),
      siteUrl('/admissions#fees'),
    ].join('\n');
  },

  calendar: ({ events }: Facts) =>
    events.length === 0
      ? `Nothing is on the calendar at the moment. ${siteUrl('/events')}`
      : [
          '*Coming up*',
          ...events.map(
            (event) =>
              `• ${eventDay(event)}: ${event.title}${event.location ? ` (${event.location})` : ''}`,
          ),
          '',
          `Full calendar: ${siteUrl('/events')}`,
        ].join('\n'),

  news: ({ news }: Facts) =>
    news.length === 0
      ? `There is no news at the moment. ${siteUrl('/news')}`
      : [
          '*Latest news*',
          ...news.map((post) => `• ${post.title}\n  ${siteUrl(`/news/${post.slug}`)}`),
        ].join('\n'),

  bus: ({ routes }: Facts) =>
    routes.length === 0
      ? 'The school bus is not running any published routes at the moment. Please ask the school office.'
      : [
          '*School bus routes*',
          ...routes
            .slice(0, 8)
            .map(
              (route) =>
                `• *${route.name}:* leaves ${route.morningDeparts}, returns ${route.afternoonDeparts}, ${formatNaira(route.feePerTermKobo)} a term. Stops: ${clip(route.stops.map((stop) => stop.name).join(', '), 200)}`,
            ),
          '',
          siteUrl('/transport'),
        ].join('\n'),

  app: ({ school }: Facts) =>
    `Keep ${school.schoolName} on your phone like an app. There is nothing to download from a store: open this link in Chrome or Safari and follow the steps.\n\n${siteUrl('/app')}`,

  contact: ({ school, contact, fill }: Facts) =>
    [
      `*${school.schoolName}*`,
      school.address,
      fill(contact.sidebar.officeHours),
      '',
      `Phone: ${school.phone}`,
      `Email: ${school.email}`,
      '',
      fill(contact.sidebar.directions),
    ].join('\n'),
};

// ── For the AI ──────────────────────────────────────────────────────────────

/**
 * Every public fact as plain text. The wording and order depend only on the
 * data, so the prompt stays byte-for-byte the same between edits and Claude
 * can reuse it from its cache.
 */
export const factsForAi = (facts: Facts): string => {
  const { school, fill, admissions, contact, studentLife, academics, ops } = facts;
  return [
    `School: ${school.schoolName} (short name ${school.shortName}), a secondary school, JSS 1 to SSS 3.`,
    `Motto: ${school.motto}. Founded ${school.foundedYear}. Principal: ${school.principalName}.`,
    `Students: ${school.studentCount}. Teachers: ${school.teacherCount}. Clubs: ${school.clubCount}. WAEC: ${school.waecCreditRate}% of the latest candidates earned five or more credits including English and Mathematics.`,
    '',
    '## Contact',
    answers.contact(facts),
    '',
    '## Admissions',
    fill(admissions.hero.intro),
    answers.admissions(facts),
    answers.apply(facts),
    answers.dates(facts),
    '',
    '## Admissions questions and answers',
    ...admissions.faq.items.map((item) => `Q: ${fill(item.question)}\nA: ${fill(item.answer)}`),
    '',
    '## Fees',
    answers.fees(facts),
    ops.applicationFeeNaira > 0
      ? `Application fee, paid online: ${formatNaira(ops.applicationFeeNaira * 100)}.`
      : '',
    ops.acceptanceFeeNaira > 0
      ? `Acceptance fee: ${formatNaira(ops.acceptanceFeeNaira * 100)}.`
      : '',
    '',
    '## Academics',
    `Junior secondary subjects: ${academics.junior.subjects.map(fill).join(', ')}.`,
    ...academics.streams.items.map(
      (stream) =>
        `${fill(stream.name)} stream: ${fill(stream.summary)} Subjects: ${stream.subjects.map(fill).join(', ')}.`,
    ),
    '',
    '## Student life',
    fill(studentLife.hero.intro),
    `Clubs: ${studentLife.clubs.items.map((club) => `${fill(club.name)} (${fill(club.detail)})`).join('; ')}.`,
    `Houses: ${studentLife.houses.items.map((house) => fill(house.name)).join(', ')}.`,
    `Facilities: ${studentLife.facilities.items.map((item) => `${fill(item.name)}: ${fill(item.detail)}`).join('; ')}.`,
    '',
    '## Calendar',
    answers.calendar(facts),
    '',
    '## News',
    answers.news(facts),
    '',
    '## School bus',
    answers.bus(facts),
    '',
    '## Visits',
    fill(contact.intro.visitBody),
    '',
    '## Web pages',
    `Apply: ${siteUrl('/admissions/apply')}`,
    `Application status: ${siteUrl('/admissions/status')}`,
    `Parent portal: ${siteUrl('/parent/login')}`,
    `Student portal: ${siteUrl('/portal/login')}`,
    `Check a result with a PIN: ${siteUrl('/results/check')}`,
    `Save the parent portal as an app: ${siteUrl('/app')}`,
    `Vacancies: ${siteUrl('/careers')}`,
    `Privacy notice: ${siteUrl('/privacy')}`,
    `Safeguarding: ${siteUrl('/safeguarding')}`,
  ]
    .filter((line, index, all) => line !== '' || all[index - 1] !== '')
    .join('\n');
};
