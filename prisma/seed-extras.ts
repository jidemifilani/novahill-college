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

const seedOperations = async (db: PrismaClient, { note }: SeedHelpers) => {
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
        whatsappNumber: '+234 803 000 0000',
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

// ── Run ─────────────────────────────────────────────────────────────────────

export const EXTRA_FINGERPRINT_TABLES = [
  'guardians',
  'guardian_students',
  'assessment_slots',
  'invoices',
  'invoice_lines',
  'payments',
  'term_reports',
];

export const seedExtras = async (db: PrismaClient, helpers: SeedHelpers) => {
  await seedOperations(db, helpers);
  await seedParents(db, helpers);
  await seedSlots(db, helpers);
  await seedInvoices(db, helpers);
  await seedTermReports(db, helpers);
};
