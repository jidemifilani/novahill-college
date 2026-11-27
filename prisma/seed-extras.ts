/**
 * Sample data for the modules added after the first release (parents, and
 * later fees, attendance, timetables and the rest). Same rules as seed.ts:
 * target-state upserts keyed on natural keys, so a second run writes nothing.
 * ALL CONTENT IS SAMPLE DATA.
 */
import type { PrismaClient } from '../src/generated/prisma/client';

export type SeedHelpers = {
  note: (section: string, created: number) => void;
  hashPassword: (password: string) => Promise<string>;
  isProduction: boolean;
};

export const PARENT_PASSWORD = process.env.SEED_PARENT_PASSWORD ?? 'Parent!2026';
export const DEMO_PARENT_EMAIL = 'parent@novahill.example';

// ── Parents ─────────────────────────────────────────────────────────────────

const splitName = (full: string) => {
  const parts = full
    .replace(/^(mr|mrs|ms|miss|dr|chief)\.?\s+/i, '')
    .trim()
    .split(/\s+/);
  return { firstName: parts[0] ?? 'Parent', lastName: parts.slice(1).join(' ') || 'Parent' };
};

const seedParents = async (db: PrismaClient, { note, hashPassword }: SeedHelpers) => {
  // The demo parent has two children: the JSS 1 demo student and a senior one.
  const first = await db.student.findUnique({
    where: { admissionNumber: 'NHC/2026/0001' },
    select: { id: true, guardianName: true, guardianPhone: true },
  });
  const senior = await db.student.findFirst({
    where: { passwordHash: { not: null }, class: { level: 'SSS2' } },
    orderBy: { admissionNumber: 'asc' },
    select: { id: true },
  });
  if (!first) return;

  const { firstName, lastName } = splitName(first.guardianName);
  let parent = await db.guardian.findUnique({ where: { email: DEMO_PARENT_EMAIL } });
  if (!parent) {
    parent = await db.guardian.create({
      data: {
        email: DEMO_PARENT_EMAIL,
        firstName,
        lastName,
        phone: first.guardianPhone,
        preferredChannel: 'WHATSAPP',
        passwordHash: await hashPassword(PARENT_PASSWORD),
        status: 'ACTIVE',
      },
    });
    note('parents', 1);
  }
  const links = [
    { studentId: first.id, relationship: 'Mother' },
    ...(senior ? [{ studentId: senior.id, relationship: 'Mother' }] : []),
  ];
  const linked = await db.guardianStudent.createMany({
    data: links.map((link) => ({ guardianId: parent.id, ...link })),
    skipDuplicates: true,
  });
  note('parent links', linked.count);

  // A second parent who has been invited but not activated yet.
  const second = await db.student.findUnique({
    where: { admissionNumber: 'NHC/2026/0002' },
    select: { id: true, guardianName: true, guardianPhone: true, guardianEmail: true },
  });
  if (second?.guardianEmail) {
    const names = splitName(second.guardianName);
    let invited = await db.guardian.findUnique({ where: { email: second.guardianEmail } });
    if (!invited) {
      invited = await db.guardian.create({
        data: {
          email: second.guardianEmail,
          firstName: names.firstName,
          lastName: names.lastName,
          phone: second.guardianPhone,
          status: 'INVITED',
        },
      });
      note('parents', 1);
    }
    const result = await db.guardianStudent.createMany({
      data: [{ guardianId: invited.id, studentId: second.id, relationship: 'Father' }],
      skipDuplicates: true,
    });
    note('parent links', result.count);
  }
};

// ── Operations settings ─────────────────────────────────────────────────────

const seedOperations = async (db: PrismaClient, { note, isProduction }: SeedHelpers) => {
  const exists = await db.setting.findUnique({ where: { key: 'school.operations' } });
  if (exists) return;
  await db.setting.create({
    data: {
      key: 'school.operations',
      value: {
        dpoName: 'Mr. Tunde Bakare',
        dpoEmail: 'privacy@novahill.example',
        applicationRetentionMonths: 24,
        messageRetentionMonths: 12,
        applicationFeeNaira: 10000,
        acceptanceFeeNaira: 100000,
        offerAcceptanceDays: 14,
        bankName: 'Sample Bank Plc',
        bankAccountName: 'Novahill College Fees Account',
        bankAccountNumber: '0123456789',
        // A sample number could belong to a real person: never on a live site.
        whatsappNumber: isProduction ? '' : '+234 803 000 0000',
        tourVideoUrl: '',
        safeguardingLeadName: 'Mrs. Folake Adeyemi',
        safeguardingEmail: 'safeguarding@novahill.example',
      },
    },
  });
  note('settings', 1);
};

// ── Assessment sessions ─────────────────────────────────────────────────────

const SLOTS = [
  { date: '2027-01-16T09:00:00+01:00', location: 'Main hall', capacity: 60, levels: ['JSS1'] },
  { date: '2027-01-23T09:00:00+01:00', location: 'Main hall', capacity: 60, levels: ['JSS1'] },
  {
    date: '2027-01-30T10:00:00+01:00',
    location: 'Science block, room 2',
    capacity: 30,
    levels: ['SSS1'],
  },
] as const;

const seedSlots = async (db: PrismaClient, { note }: SeedHelpers) => {
  for (const slot of SLOTS) {
    const startsAt = new Date(slot.date);
    const existing = await db.assessmentSlot.findFirst({
      where: { startsAt, location: slot.location },
    });
    if (existing) continue;
    await db.assessmentSlot.create({
      data: {
        startsAt,
        location: slot.location,
        capacity: slot.capacity,
        entryLevels: [...slot.levels],
      },
    });
    note('assessment sessions', 1);
  }
};

// ── Invoices and payments ───────────────────────────────────────────────────

const pad = (value: number) => String(value).padStart(5, '0');

/**
 * Current-term invoices for every active student, with a believable spread:
 * about half paid in full, a fifth part paid, the rest unpaid. Mirrors
 * issueInvoices in src/server/billing-service.ts (which cannot run here).
 */
const seedInvoices = async (db: PrismaClient, { note }: SeedHelpers) => {
  const term = await db.term.findFirst({ where: { isCurrent: true }, include: { session: true } });
  if (!term) return;
  const code = `${term.session.name.slice(2, 4)}${term.session.name.slice(7, 9)}`;
  const items = await db.feeItem.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
  });
  const students = await db.student.findMany({
    where: { deletedAt: null, status: 'ACTIVE', classId: { not: null } },
    orderBy: { admissionNumber: 'asc' },
    select: {
      id: true,
      classId: true,
      enrolledOn: true,
      guardianName: true,
      guardianEmail: true,
      class: { select: { level: true } },
    },
  });

  // The demo parent's senior child always owes, so online payment can be tried.
  const owing = new Set(
    (
      await db.guardianStudent.findMany({
        where: {
          guardian: { email: DEMO_PARENT_EMAIL },
          student: { class: { level: { in: ['SSS1', 'SSS2', 'SSS3'] } } },
        },
        select: { studentId: true },
      })
    ).map((link) => link.studentId),
  );

  let sequence = 0;
  let receipt = 0;
  for (const [index, student] of students.entries()) {
    sequence += 1;
    const number = `INV-${code}-${pad(sequence)}`;
    if (
      await db.invoice.findUnique({
        where: { studentId_termId: { studentId: student.id, termId: term.id } },
      })
    ) {
      continue;
    }
    const group = student.class?.level.startsWith('JSS') ? 'JUNIOR' : 'SENIOR';
    const isNew = student.enrolledOn >= term.session.startsOn;
    const lines = items.filter(
      (item) =>
        (item.group === 'ALL' || item.group === group) &&
        (item.frequency === 'PER_TERM' ||
          (item.frequency === 'PER_SESSION' && term.name === 'FIRST') ||
          (item.frequency === 'ONE_TIME' && isNew)),
    );
    if (lines.length === 0) continue;
    const total = lines.reduce((sum, item) => sum + item.amountKobo, 0);
    // Deterministic spread by position: 0-4 paid, 5-6 part paid, 7-9 unpaid.
    const bucket = owing.has(student.id) ? 9 : index % 10;
    const paid = bucket < 5 ? total : bucket < 7 ? Math.round(total / 2 / 100) * 100 : 0;
    await db.invoice.create({
      data: {
        number,
        studentId: student.id,
        termId: term.id,
        classId: student.classId,
        totalKobo: total,
        paidKobo: paid,
        status: paid === 0 ? 'UNPAID' : paid >= total ? 'PAID' : 'PART_PAID',
        dueDate: new Date(term.startsOn.getTime() + 14 * 86_400_000),
        lines: {
          create: lines.map((item, order) => ({
            feeItemId: item.id,
            label: item.label,
            amountKobo: item.amountKobo,
            sortOrder: order,
          })),
        },
        ...(paid > 0
          ? {
              payments: {
                create: {
                  reference: `SEED-${number}`,
                  receiptNumber: `RCT-${code}-${pad((receipt += 1))}`,
                  purpose: 'SCHOOL_FEES',
                  method: bucket % 2 === 0 ? 'BANK_TRANSFER' : 'ONLINE',
                  status: 'SUCCESS',
                  amountKobo: paid,
                  payerName: student.guardianName,
                  payerEmail: student.guardianEmail,
                  paidAt: new Date(term.startsOn.getTime() + (3 + bucket) * 86_400_000),
                  providerReference: bucket % 2 === 0 ? `TRF${String(100000 + sequence)}` : null,
                },
              },
            }
          : {}),
      },
    });
    note('invoices', 1);
  }
  // Keep the invoice and receipt counters ahead of the seeded numbers.
  for (const [key, table, column] of [
    [`inv:${term.session.name}`, 'invoices', 'number'],
    [`rct:${term.session.name}`, 'payments', 'receiptNumber'],
  ] as const) {
    await db.$executeRawUnsafe(
      `INSERT INTO counters ("key", "value")
       SELECT $1, COALESCE(MAX(CAST(split_part("${column}", '-', 3) AS integer)), 0) FROM ${table} WHERE "${column}" LIKE $2
       ON CONFLICT ("key") DO UPDATE SET "value" = GREATEST(counters."value", EXCLUDED."value")`,
      key,
      `${key.startsWith('inv') ? 'INV' : 'RCT'}-${code}-%`,
    );
  }
};

// ── Report-card remarks ─────────────────────────────────────────────────────

const TEACHER_REMARKS = [
  'A steady, hard-working term. Keep asking questions in class.',
  'Excellent effort and a positive attitude. Well done.',
  'Good progress. More attention to homework will lift the grades further.',
  'A thoughtful member of the class who helps others. Keep it up.',
  'Capable of more. Aim to finish classwork on time next term.',
  'Very good results and consistent effort across subjects.',
];
const PRINCIPAL_REMARKS = [
  'A good report. Keep working steadily.',
  'Well done. Aim even higher next term.',
  'Promising. Focus on consistency.',
];

/** Remarks, ratings and attendance for every published term, so sample cards look complete. */
const seedTermReports = async (db: PrismaClient, { note }: SeedHelpers) => {
  const publications = await db.resultPublication.findMany({
    select: { classId: true, termId: true },
  });
  let created = 0;
  for (const publication of publications) {
    const entries = await db.scoreEntry.findMany({
      where: { classId: publication.classId, termId: publication.termId },
      distinct: ['studentId'],
      select: { studentId: true },
      orderBy: { studentId: 'asc' },
    });
    const existing = new Set(
      (
        await db.termReport.findMany({
          where: { classId: publication.classId, termId: publication.termId },
          select: { studentId: true },
        })
      ).map((row) => row.studentId),
    );
    const rows = entries
      .filter((entry) => !existing.has(entry.studentId))
      .map((entry, index) => {
        const seed = entry.studentId.charCodeAt(0) + entry.studentId.charCodeAt(1) + index;
        const score = (offset: number) => 3 + ((seed + offset) % 3);
        return {
          studentId: entry.studentId,
          termId: publication.termId,
          classId: publication.classId,
          teacherRemark: TEACHER_REMARKS[seed % TEACHER_REMARKS.length] ?? null,
          principalRemark: PRINCIPAL_REMARKS[seed % PRINCIPAL_REMARKS.length] ?? null,
          ratings: {
            punctuality: score(0),
            neatness: score(1),
            politeness: score(2),
            honesty: score(3),
            teamwork: score(4),
            leadership: score(5),
            handwriting: score(6),
            sports: score(7),
            creativity: score(8),
            fluency: score(9),
          },
          daysOpened: 62,
          daysPresent: 62 - (seed % 7),
        };
      });
    if (rows.length > 0) {
      const result = await db.termReport.createMany({ data: rows, skipDuplicates: true });
      created += result.count;
    }
  }
  note('term reports', created);
};

// ── Timetables ──────────────────────────────────────────────────────────────

const DAYS = [1, 2, 3, 4, 5];
const PERIOD_COUNT = 8;

/**
 * A full week for every class, clash-free: a teacher is never placed in two
 * classes in the same period, so the timetable editor accepts every seeded
 * week as it stands.
 */
const seedTimetables = async (db: PrismaClient, { note }: SeedHelpers) => {
  if ((await db.timetableSlot.count()) > 0) return;
  const classes = await db.schoolClass.findMany({ orderBy: [{ level: 'asc' }, { arm: 'asc' }] });
  const subjects = await db.subject.findMany({ orderBy: [{ isCore: 'desc' }, { name: 'asc' }] });
  const assignments = await db.teachingAssignment.findMany();
  const busy = new Set<string>();
  const rows: {
    classId: string;
    dayOfWeek: number;
    period: number;
    subjectId: string | null;
    teacherId: string | null;
    label: string | null;
  }[] = [];

  classes.forEach((schoolClass, classIndex) => {
    const offered = subjects.filter(
      (subject) =>
        subject.levels.includes(schoolClass.level) &&
        (subject.streams.length === 0 || subject.streams.includes(schoolClass.stream)),
    );
    // Core subjects twice a week or more, the rest at least once.
    const rotation = [
      ...offered.filter((s) => s.isCore),
      ...offered.filter((s) => s.isCore),
      ...offered,
    ];
    let cursor = classIndex * 3;
    for (const day of DAYS) {
      for (let period = 1; period <= PERIOD_COUNT; period += 1) {
        if (day === 1 && period === 1) {
          rows.push({
            classId: schoolClass.id,
            dayOfWeek: day,
            period,
            subjectId: null,
            teacherId: null,
            label: 'Assembly',
          });
          continue;
        }
        if (day === 5 && period === PERIOD_COUNT) {
          rows.push({
            classId: schoolClass.id,
            dayOfWeek: day,
            period,
            subjectId: null,
            teacherId: null,
            label: 'Clubs and societies',
          });
          continue;
        }
        let placed = false;
        for (let attempt = 0; attempt < rotation.length && !placed; attempt += 1) {
          const subject = rotation[(cursor + attempt) % rotation.length];
          if (!subject) continue;
          const teacherId =
            assignments.find((a) => a.classId === schoolClass.id && a.subjectId === subject.id)
              ?.userId ?? null;
          if (teacherId && busy.has(`${teacherId}:${day}:${period}`)) continue;
          if (teacherId) busy.add(`${teacherId}:${day}:${period}`);
          rows.push({
            classId: schoolClass.id,
            dayOfWeek: day,
            period,
            subjectId: subject.id,
            teacherId,
            label: null,
          });
          cursor += attempt + 1;
          placed = true;
        }
        if (!placed) {
          rows.push({
            classId: schoolClass.id,
            dayOfWeek: day,
            period,
            subjectId: null,
            teacherId: null,
            label: 'Private study',
          });
        }
      }
    }
  });
  const result = await db.timetableSlot.createMany({ data: rows, skipDuplicates: true });
  note('timetable periods', result.count);
};

// ── Homework ────────────────────────────────────────────────────────────────

const HOMEWORK = [
  [
    'Exercise 4B, questions 1 to 10',
    'Show your working for every question. Bring your exercise book on the due date.',
  ],
  ['Read chapter 6 and summarise it', 'Write a one-page summary of the chapter in your own words.'],
  [
    'Practical write-up',
    'Write up last week’s practical: aim, apparatus, method, results and conclusion.',
  ],
];

const seedHomework = async (db: PrismaClient, { note }: SeedHelpers) => {
  const assignments = await db.teachingAssignment.findMany({ orderBy: { createdAt: 'asc' } });
  let created = 0;
  for (const [index, assignment] of assignments.entries()) {
    if (index % 2 === 1) continue;
    const exists = await db.homework.findFirst({
      where: { classId: assignment.classId, subjectId: assignment.subjectId },
    });
    if (exists) continue;
    const [title, instructions] = HOMEWORK[index % HOMEWORK.length]!;
    const due = new Date();
    due.setUTCDate(due.getUTCDate() + 2 + (index % 6));
    due.setUTCHours(7, 0, 0, 0);
    await db.homework.create({
      data: {
        classId: assignment.classId,
        subjectId: assignment.subjectId,
        title: title!,
        instructions: instructions!,
        dueAt: due,
        setById: assignment.userId,
      },
    });
    created += 1;
  }
  note('homework', created);
};

// ── Attendance ──────────────────────────────────────────────────────────────

/** The last ten school days of the current term, for every class. */
const seedAttendance = async (db: PrismaClient, { note }: SeedHelpers) => {
  const term = await db.term.findFirst({ where: { isCurrent: true } });
  if (!term) return;
  const days: Date[] = [];
  const cursor = new Date();
  cursor.setUTCHours(0, 0, 0, 0);
  while (days.length < 10) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (cursor < term.startsOn) break;
    const weekday = cursor.getUTCDay();
    if (weekday !== 0 && weekday !== 6) days.push(new Date(cursor));
  }
  const students = await db.student.findMany({
    where: { deletedAt: null, status: 'ACTIVE', classId: { not: null } },
    select: { id: true, classId: true },
    orderBy: { admissionNumber: 'asc' },
  });
  let created = 0;
  for (const [dayIndex, date] of days.entries()) {
    const rows = students.map((student, index) => {
      const roll = (index * 7 + dayIndex * 13) % 40;
      const status =
        roll === 0 ? 'ABSENT' : roll === 1 ? 'LATE' : roll === 2 ? 'EXCUSED' : 'PRESENT';
      return {
        studentId: student.id,
        classId: student.classId!,
        date,
        status: status as 'ABSENT' | 'LATE' | 'EXCUSED' | 'PRESENT',
        notifiedAt: status === 'ABSENT' ? date : null,
      };
    });
    const result = await db.attendanceRecord.createMany({ data: rows, skipDuplicates: true });
    created += result.count;
  }
  note('attendance marks', created);
};

// ── Lesson notes ────────────────────────────────────────────────────────────

const seedLessonNotes = async (db: PrismaClient, { note }: SeedHelpers) => {
  if ((await db.lessonNote.count()) > 0) return;
  const writers = await db.user.findMany({
    where: { email: { in: ['f.ibrahim@novahill.example', 'o.nwosu@novahill.example'] } },
    include: { teachingAssignments: { include: { subject: true, class: true }, take: 1 } },
  });
  const reviewer = await db.user.findUnique({ where: { email: 'k.adeyemi@novahill.example' } });
  const monday = new Date();
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  monday.setUTCHours(0, 0, 0, 0);
  let created = 0;
  for (const writer of writers) {
    const assignment = writer.teachingAssignments[0];
    if (!assignment) continue;
    const plans = [
      {
        status: 'APPROVED' as const,
        weeks: -1,
        topic: `${assignment.subject.name}: revision of last week`,
      },
      {
        status: 'SUBMITTED' as const,
        weeks: 0,
        topic: `${assignment.subject.name}: introduction to the new unit`,
      },
      { status: 'DRAFT' as const, weeks: 1, topic: `${assignment.subject.name}: guided practice` },
    ];
    for (const plan of plans) {
      const week = new Date(monday);
      week.setUTCDate(week.getUTCDate() + plan.weeks * 7);
      await db.lessonNote.create({
        data: {
          teacherId: writer.id,
          subjectId: assignment.subjectId,
          classLevel: assignment.class.level,
          weekStarting: week,
          topic: plan.topic,
          objectives:
            'By the end of the lesson, students should be able to explain the key ideas and apply them to two worked examples.',
          content:
            'Introduction: recap the previous lesson with three quick questions.\n\nPresentation: explain the new idea step by step, with examples on the board.\n\nEvaluation: five short questions in pairs, then class discussion.\n\nAssignment: the exercise set on the class homework page.',
          resources: 'Textbook, whiteboard, charts',
          status: plan.status,
          submittedAt: plan.status === 'DRAFT' ? null : week,
          reviewerId: plan.status === 'APPROVED' ? (reviewer?.id ?? null) : null,
          reviewedAt: plan.status === 'APPROVED' ? week : null,
          reviewComment:
            plan.status === 'APPROVED' ? 'Clear objectives and a good evaluation. Approved.' : null,
        },
      });
      created += 1;
    }
  }
  note('lesson notes', created);
};

// ── Gallery, testimonials and exam results (development only) ─────────────
//
// A live school must publish only real photos, real words with consent and
// real results, so none of this is seeded in production.

const SAMPLE_RESULTS = [
  { year: 2025, exam: 'WAEC', candidates: 112, fiveCreditsWithCore: 101, distinctions: 38 },
  { year: 2024, exam: 'WAEC', candidates: 104, fiveCreditsWithCore: 91, distinctions: 31 },
  { year: 2023, exam: 'WAEC', candidates: 98, fiveCreditsWithCore: 83, distinctions: 24 },
  { year: 2025, exam: 'NECO', candidates: 109, fiveCreditsWithCore: 97, distinctions: null },
  { year: 2024, exam: 'NECO', candidates: 101, fiveCreditsWithCore: 88, distinctions: null },
  { year: 2025, exam: 'BECE', candidates: 126, fiveCreditsWithCore: 121, distinctions: 47 },
  { year: 2024, exam: 'BECE', candidates: 119, fiveCreditsWithCore: 112, distinctions: 40 },
] as const;

const SAMPLE_TESTIMONIALS = [
  {
    name: 'Mrs Funke A.',
    role: 'Parent of an SSS 2 student',
    quote:
      'The weekly updates and the report card online mean I always know how my daughter is doing, even when I travel for work.',
  },
  {
    name: 'Mr Emeka O.',
    role: 'Parent of JSS 1 twins',
    quote:
      'Admission was clear from start to finish. We applied online, booked the assessment and paid the acceptance fee without a single trip to the bank.',
  },
  {
    name: 'Tolu B.',
    role: 'Class of 2023, now studying Medicine',
    quote:
      'My chemistry teacher stayed after school every Thursday before WAEC. That extra hour is the reason I got my A1.',
  },
];

const SAMPLE_SCENES = [
  { hue: 220, alt: 'Sample illustration standing in for a photo of the 100 metres final' },
  { hue: 260, alt: 'Sample illustration standing in for a photo of the house relay teams' },
  { hue: 84, alt: 'Sample illustration standing in for a photo of the gold-house cheering section' },
  { hue: 150, alt: 'Sample illustration standing in for a photo of the long-jump pit' },
  { hue: 25, alt: 'Sample illustration standing in for a photo of the prize table' },
  { hue: 190, alt: 'Sample illustration standing in for a photo of the closing march past' },
];

/** A soft abstract picture, so the sample album is not empty and is never mistaken for real children. */
const sceneSvg = (hue: number, index: number) => {
  // hsl, not oklch: sharp's SVG renderer (librsvg) paints unknown colour syntax black.
  const colour = (l: number, c: number, h: number) =>
    `hsl(${Math.round(h) % 360} ${Math.round(Math.min(1, c * 4) * 100)}% ${Math.round(l * 100)}%)`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200" viewBox="0 0 1600 1200">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colour(0.32, 0.08, hue)}"/><stop offset="1" stop-color="${colour(0.18, 0.04, hue + 40)}"/></linearGradient></defs>
<rect width="1600" height="1200" fill="url(#g)"/>
<circle cx="${300 + index * 170}" cy="380" r="260" fill="${colour(0.72, 0.15, hue)}" opacity="0.35"/>
<circle cx="${1250 - index * 90}" cy="760" r="340" fill="${colour(0.84, 0.12, 84)}" opacity="0.18"/>
<path d="M0 980 C 400 880, 1200 1080, 1600 940 L1600 1200 L0 1200 Z" fill="${colour(0.45, 0.1, 150)}" opacity="0.55"/>
<path d="M0 1040 C 500 960, 1100 1120, 1600 1010" stroke="${colour(0.95, 0.02, hue)}" stroke-width="10" fill="none" opacity="0.5"/>
</svg>`;
};

const seedShowcase = async (db: PrismaClient, { note, isProduction }: SeedHelpers) => {
  if (isProduction) return;

  let results = 0;
  for (const row of SAMPLE_RESULTS) {
    const existing = await db.examResultSummary.findUnique({
      where: { year_exam: { year: row.year, exam: row.exam } },
    });
    if (existing) continue;
    await db.examResultSummary.create({
      data: { ...row, note: row.year === 2025 && row.exam === 'WAEC' ? 'Best result in the school’s history (sample figure).' : null, isPublished: true },
    });
    results += 1;
  }
  note('exam results', results);

  let testimonials = 0;
  for (const [index, row] of SAMPLE_TESTIMONIALS.entries()) {
    const existing = await db.testimonial.findFirst({ where: { name: row.name, deletedAt: null } });
    if (existing) continue;
    await db.testimonial.create({
      data: { ...row, consentConfirmed: true, isPublished: true, sortOrder: index },
    });
    testimonials += 1;
  }
  note('testimonials', testimonials);

  const slug = 'inter-house-sports-2026';
  const album =
    (await db.album.findUnique({ where: { slug } })) ??
    (await db.album.create({
      data: {
        slug,
        title: 'Inter-house sports 2026',
        description:
          'Sample album: the illustrations stand in for real photos, which the school uploads with parental consent.',
        eventDate: new Date('2026-03-14T00:00:00Z'),
        isPublished: true,
      },
    }));
  if ((await db.photo.count({ where: { albumId: album.id } })) > 0) {
    note('gallery photos', 0);
    return;
  }
  const { default: sharp } = await import('sharp');
  const { createHash } = await import('node:crypto');
  let photos = 0;
  let coverId: string | null = null;
  for (const [index, scene] of SAMPLE_SCENES.entries()) {
    const { data, info } = await sharp(Buffer.from(sceneSvg(scene.hue, index)))
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    const bytes = new Uint8Array(data);
    const file = await db.storedFile.create({
      data: {
        ownerType: 'Photo',
        ownerId: album.id,
        purpose: 'gallery_photo',
        fileName: `sample-${index + 1}.webp`,
        contentType: 'image/webp',
        sizeBytes: bytes.length,
        sha256: createHash('sha256').update(bytes).digest('hex'),
        data: bytes,
        isPublic: true,
        width: info.width,
        height: info.height,
      },
      select: { id: true },
    });
    const photo = await db.photo.create({
      data: {
        albumId: album.id,
        fileId: file.id,
        altText: scene.alt,
        caption: index === 0 ? 'Sample caption: the final of the senior boys’ 100 m.' : null,
        sortOrder: index,
        width: info.width,
        height: info.height,
        consentConfirmed: true,
      },
    });
    coverId ??= photo.id;
    photos += 1;
  }
  await db.album.update({ where: { id: album.id }, data: { coverPhotoId: coverId } });
  note('gallery photos', photos);
};

// ── Run ─────────────────────────────────────────────────────────────────────

export const EXTRA_FINGERPRINT_TABLES = [
  'guardians',
  'guardian_students',
  'assessment_slots',
  'invoices',
  'invoice_lines',
  'payments',
  'term_reports',
  'timetable_slots',
  'homework',
  'lesson_notes',
  'exam_results',
  'testimonials',
  'albums',
  'photos',
];

export const seedExtras = async (db: PrismaClient, helpers: SeedHelpers) => {
  await seedOperations(db, helpers);
  await seedParents(db, helpers);
  await seedSlots(db, helpers);
  await seedInvoices(db, helpers);
  await seedTermReports(db, helpers);
  await seedTimetables(db, helpers);
  await seedHomework(db, helpers);
  await seedAttendance(db, helpers);
  await seedLessonNotes(db, helpers);
  await seedShowcase(db, helpers);
};
