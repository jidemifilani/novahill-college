/**
 * Development seed: a believable school with sample people, classes, results,
 * admissions and website content. ALL CONTENT IS SAMPLE DATA.
 *
 * Re-runnable by design. Every section converges on a target state through
 * upserts keyed on stable natural keys (emails, admission numbers, slugs,
 * references) and `createMany({ skipDuplicates })`, so a second run writes
 * nothing new. `pnpm db:seed` twice in a row must leave identical row counts.
 *
 * This script runs under plain Node (tsx), where modules guarded by
 * `server-only` refuse to load, so it uses its own Prisma client and only
 * imports pure modules.
 */
import 'dotenv/config';

import { createHash } from 'node:crypto';

import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from 'bcryptjs';

import { PrismaClient } from '../src/generated/prisma/client';
import type { ClassLevel, Gender, Stream } from '../src/generated/prisma/enums';
import { syncClassHistory } from '../src/lib/class-history';
import { computeResult } from '../src/lib/grading';

import { EXTRA_FINGERPRINT_TABLES, PARENT_PASSWORD, seedExtras } from './seed-extras';
import {
  ALL_PERMISSION_KEYS,
  PERMISSIONS,
  ROLE_PRESETS,
  resolvePresetPermissions,
  splitPermission,
} from '../src/lib/rbac/permissions';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');

const isProduction = process.env.NODE_ENV === 'production';
const STAFF_PASSWORD = process.env.SEED_STAFF_PASSWORD ?? 'Novahill!Dev2026';
const STUDENT_PASSWORD = process.env.SEED_STUDENT_PASSWORD ?? 'Student!2026';
if (
  isProduction &&
  (!process.env.SEED_STAFF_PASSWORD ||
    !process.env.SEED_STUDENT_PASSWORD ||
    !process.env.SEED_PARENT_PASSWORD)
) {
  throw new Error(
    'Refusing to seed production with the documented development passwords. Set SEED_STAFF_PASSWORD, SEED_STUDENT_PASSWORD and SEED_PARENT_PASSWORD.',
  );
}
const BCRYPT_COST = Math.max(12, Number.parseInt(process.env.BCRYPT_COST ?? '12', 10) || 12);

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

/** Same pre-hash as src/lib/auth/password.ts, so seeded passwords verify. */
const hashPassword = (password: string) =>
  hash(createHash('sha256').update(password, 'utf8').digest('base64'), BCRYPT_COST);

/** Deterministic PRNG so every run generates the same names and scores. */
const mulberry32 = (seed: number) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const rand = mulberry32(20261119);
const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)] as T;
const between = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const lagos = (iso: string) => new Date(`${iso}:00+01:00`);

const counts: Record<string, number> = {};
const note = (section: string, created: number) => {
  counts[section] = (counts[section] ?? 0) + created;
};

// ── Access control ──────────────────────────────────────────────────────────

const seedAccessControl = async () => {
  for (const key of ALL_PERMISSION_KEYS) {
    const { resource, action } = splitPermission(key);
    await db.permission.upsert({
      where: { key },
      create: {
        key,
        resource,
        action,
        group: PERMISSIONS[key].group,
        description: PERMISSIONS[key].description,
      },
      update: { group: PERMISSIONS[key].group, description: PERMISSIONS[key].description },
    });
  }
  const permissionIds = new Map(
    (await db.permission.findMany({ select: { id: true, key: true } })).map((p) => [p.key, p.id]),
  );

  for (const preset of ROLE_PRESETS) {
    const role = await db.role.upsert({
      where: { key: preset.key },
      create: {
        key: preset.key,
        name: preset.name,
        description: preset.description,
        level: preset.level,
        isSystem: preset.isSystem,
      },
      update: {
        name: preset.name,
        description: preset.description,
        level: preset.level,
        isSystem: preset.isSystem,
        deletedAt: null,
      },
    });
    const wanted = resolvePresetPermissions(preset)
      .map((key) => permissionIds.get(key))
      .filter((id): id is string => Boolean(id));
    const result = await db.rolePermission.createMany({
      data: wanted.map((permissionId) => ({ roleId: role.id, permissionId })),
      skipDuplicates: true,
    });
    note('role permissions', result.count);
    // System presets are the source of truth: drop grants that are no longer in the preset.
    await db.rolePermission.deleteMany({
      where: { roleId: role.id, permissionId: { notIn: wanted } },
    });
  }
};

// ── Staff ───────────────────────────────────────────────────────────────────

type StaffSeed = {
  email: string;
  firstName: string;
  lastName: string;
  jobTitle: string;
  roles: string[];
};

const STAFF: StaffSeed[] = [
  {
    email: 'admin@novahill.example',
    firstName: 'Ifeoluwa',
    lastName: 'Adebayo',
    jobTitle: 'ICT Administrator',
    roles: ['super_admin'],
  },
  {
    email: 'principal@novahill.example',
    firstName: 'Adaeze',
    lastName: 'Okonkwo',
    jobTitle: 'Principal',
    roles: ['principal'],
  },
  {
    email: 'exams@novahill.example',
    firstName: 'Tunde',
    lastName: 'Bakare',
    jobTitle: 'Exams & Records Officer',
    roles: ['exams_officer'],
  },
  {
    email: 'admissions@novahill.example',
    firstName: 'Halima',
    lastName: 'Yusuf',
    jobTitle: 'Admissions Officer',
    roles: ['admissions_officer'],
  },
  {
    email: 'comms@novahill.example',
    firstName: 'Chinedu',
    lastName: 'Eze',
    jobTitle: 'Communications Officer',
    roles: ['communications'],
  },
  {
    email: 'k.adeyemi@novahill.example',
    firstName: 'Kemi',
    lastName: 'Adeyemi',
    jobTitle: 'Head of Mathematics',
    roles: ['teacher', 'head_of_department'],
  },
  {
    email: 'f.ibrahim@novahill.example',
    firstName: 'Fatima',
    lastName: 'Ibrahim',
    jobTitle: 'English Language Teacher',
    roles: ['teacher'],
  },
  {
    email: 'o.nwosu@novahill.example',
    firstName: 'Obinna',
    lastName: 'Nwosu',
    jobTitle: 'Physics & Basic Science Teacher',
    roles: ['teacher'],
  },
  {
    email: 'b.okoro@novahill.example',
    firstName: 'Blessing',
    lastName: 'Okoro',
    jobTitle: 'Economics & Business Studies Teacher',
    roles: ['teacher'],
  },
  {
    email: 'bursar@novahill.example',
    firstName: 'Ngozi',
    lastName: 'Eze',
    jobTitle: 'Bursar',
    roles: ['bursar'],
  },
];

const seedStaff = async () => {
  const passwordHash = await hashPassword(STAFF_PASSWORD);
  const roleIds = new Map(
    (await db.role.findMany({ select: { id: true, key: true } })).map((r) => [r.key, r.id]),
  );
  const ids = new Map<string, string>();

  for (const person of STAFF) {
    const existing = await db.user.findUnique({
      where: { email: person.email },
      select: { id: true },
    });
    const user =
      existing ??
      (await db.user.create({
        data: {
          email: person.email,
          firstName: person.firstName,
          lastName: person.lastName,
          jobTitle: person.jobTitle,
          passwordHash,
          passwordSetAt: new Date(),
          status: 'ACTIVE',
        },
        select: { id: true },
      }));
    if (!existing) note('staff', 1);
    ids.set(person.email, user.id);
    const result = await db.userRole.createMany({
      data: person.roles.map((key) => ({ userId: user.id, roleId: roleIds.get(key) as string })),
      skipDuplicates: true,
    });
    note('staff roles', result.count);
  }
  return ids;
};

// ── Academic structure ─────────────────────────────────────────────────────

const SESSIONS = [
  {
    name: '2025/2026',
    startsOn: '2025-09-15',
    endsOn: '2026-07-24',
    terms: [
      { name: 'FIRST', startsOn: '2025-09-15', endsOn: '2025-12-12' },
      { name: 'SECOND', startsOn: '2026-01-12', endsOn: '2026-04-02' },
      { name: 'THIRD', startsOn: '2026-04-27', endsOn: '2026-07-24' },
    ],
  },
  {
    name: '2026/2027',
    startsOn: '2026-09-14',
    endsOn: '2027-07-23',
    terms: [
      { name: 'FIRST', startsOn: '2026-09-14', endsOn: '2026-12-11' },
      { name: 'SECOND', startsOn: '2027-01-11', endsOn: '2027-04-01' },
      { name: 'THIRD', startsOn: '2027-04-26', endsOn: '2027-07-23' },
    ],
  },
] as const;

const CURRENT = { session: '2026/2027', term: 'FIRST' } as const;

const seedTerms = async () => {
  const termIds = new Map<string, string>();
  for (const session of SESSIONS) {
    const row = await db.academicSession.upsert({
      where: { name: session.name },
      create: { name: session.name, startsOn: day(session.startsOn), endsOn: day(session.endsOn) },
      update: {},
    });
    for (const term of session.terms) {
      const termRow = await db.term.upsert({
        where: { sessionId_name: { sessionId: row.id, name: term.name } },
        create: {
          sessionId: row.id,
          name: term.name,
          startsOn: day(term.startsOn),
          endsOn: day(term.endsOn),
        },
        update: {},
      });
      termIds.set(`${session.name}:${term.name}`, termRow.id);
    }
  }
  // Exactly one current term. Only set it if nobody has chosen one yet, so a
  // re-seed never overrides a choice made in the admin screens.
  if ((await db.term.count({ where: { isCurrent: true } })) === 0) {
    const currentId = termIds.get(`${CURRENT.session}:${CURRENT.term}`) as string;
    await db.term.update({ where: { id: currentId }, data: { isCurrent: true } });
    await db.academicSession.update({
      where: { name: CURRENT.session },
      data: { isCurrent: true },
    });
  }
  return termIds;
};

type SubjectSeed = {
  code: string;
  name: string;
  levels: ClassLevel[];
  streams: Stream[];
  isCore: boolean;
};
const JUNIOR: ClassLevel[] = ['JSS1', 'JSS2', 'JSS3'];
const SENIOR: ClassLevel[] = ['SSS1', 'SSS2', 'SSS3'];
const ALL_LEVELS: ClassLevel[] = [...JUNIOR, ...SENIOR];

const SUBJECTS: SubjectSeed[] = [
  { code: 'ENG', name: 'English Language', levels: ALL_LEVELS, streams: [], isCore: true },
  { code: 'MTH', name: 'Mathematics', levels: ALL_LEVELS, streams: [], isCore: true },
  { code: 'CVE', name: 'Civic Education', levels: ALL_LEVELS, streams: [], isCore: true },
  { code: 'BSC', name: 'Basic Science', levels: JUNIOR, streams: [], isCore: true },
  { code: 'BTE', name: 'Basic Technology', levels: JUNIOR, streams: [], isCore: false },
  { code: 'SOS', name: 'Social Studies', levels: JUNIOR, streams: [], isCore: false },
  { code: 'BUS', name: 'Business Studies', levels: JUNIOR, streams: [], isCore: false },
  { code: 'CMP', name: 'Computer Studies', levels: JUNIOR, streams: [], isCore: false },
  { code: 'YOR', name: 'Yoruba Language', levels: JUNIOR, streams: [], isCore: false },
  { code: 'CCA', name: 'Cultural and Creative Arts', levels: JUNIOR, streams: [], isCore: false },
  { code: 'BIO', name: 'Biology', levels: SENIOR, streams: ['SCIENCE'], isCore: false },
  { code: 'CHM', name: 'Chemistry', levels: SENIOR, streams: ['SCIENCE'], isCore: false },
  { code: 'PHY', name: 'Physics', levels: SENIOR, streams: ['SCIENCE'], isCore: false },
  { code: 'FMT', name: 'Further Mathematics', levels: SENIOR, streams: ['SCIENCE'], isCore: false },
  {
    code: 'ECO',
    name: 'Economics',
    levels: SENIOR,
    streams: ['COMMERCIAL', 'HUMANITIES'],
    isCore: false,
  },
  {
    code: 'ACC',
    name: 'Financial Accounting',
    levels: SENIOR,
    streams: ['COMMERCIAL'],
    isCore: false,
  },
  { code: 'COM', name: 'Commerce', levels: SENIOR, streams: ['COMMERCIAL'], isCore: false },
  {
    code: 'GOV',
    name: 'Government',
    levels: SENIOR,
    streams: ['COMMERCIAL', 'HUMANITIES'],
    isCore: false,
  },
  {
    code: 'LIT',
    name: 'Literature in English',
    levels: SENIOR,
    streams: ['HUMANITIES'],
    isCore: false,
  },
  {
    code: 'CRS',
    name: 'Christian Religious Studies',
    levels: SENIOR,
    streams: ['HUMANITIES'],
    isCore: false,
  },
  { code: 'DPR', name: 'Data Processing', levels: SENIOR, streams: [], isCore: false },
];

type ClassSeed = {
  level: ClassLevel;
  arm: string;
  stream: Stream;
  name: string;
  formTeacher: string;
};
const CLASSES: ClassSeed[] = [
  {
    level: 'JSS1',
    arm: 'Gold',
    stream: 'GENERAL',
    name: 'JSS 1 Gold',
    formTeacher: 'f.ibrahim@novahill.example',
  },
  {
    level: 'JSS1',
    arm: 'Blue',
    stream: 'GENERAL',
    name: 'JSS 1 Blue',
    formTeacher: 'k.adeyemi@novahill.example',
  },
  {
    level: 'JSS2',
    arm: 'Gold',
    stream: 'GENERAL',
    name: 'JSS 2 Gold',
    formTeacher: 'o.nwosu@novahill.example',
  },
  {
    level: 'JSS3',
    arm: 'Gold',
    stream: 'GENERAL',
    name: 'JSS 3 Gold',
    formTeacher: 'b.okoro@novahill.example',
  },
  {
    level: 'SSS1',
    arm: 'Gold',
    stream: 'SCIENCE',
    name: 'SSS 1 Gold (Science)',
    formTeacher: 'o.nwosu@novahill.example',
  },
  {
    level: 'SSS1',
    arm: 'Blue',
    stream: 'COMMERCIAL',
    name: 'SSS 1 Blue (Commercial)',
    formTeacher: 'b.okoro@novahill.example',
  },
  {
    level: 'SSS2',
    arm: 'Gold',
    stream: 'SCIENCE',
    name: 'SSS 2 Gold (Science)',
    formTeacher: 'k.adeyemi@novahill.example',
  },
  {
    level: 'SSS2',
    arm: 'Blue',
    stream: 'HUMANITIES',
    name: 'SSS 2 Blue (Humanities)',
    formTeacher: 'f.ibrahim@novahill.example',
  },
  {
    level: 'SSS3',
    arm: 'Gold',
    stream: 'SCIENCE',
    name: 'SSS 3 Gold (Science)',
    formTeacher: 'k.adeyemi@novahill.example',
  },
];

const offered = (subject: SubjectSeed, schoolClass: ClassSeed) =>
  subject.levels.includes(schoolClass.level) &&
  (subject.streams.length === 0 || subject.streams.includes(schoolClass.stream));

const seedStructure = async (staffIds: Map<string, string>) => {
  const subjectIds = new Map<string, string>();
  for (const subject of SUBJECTS) {
    const row = await db.subject.upsert({
      where: { code: subject.code },
      create: subject,
      update: {},
    });
    subjectIds.set(subject.code, row.id);
  }
  const classIds = new Map<string, string>();
  for (const schoolClass of CLASSES) {
    const row = await db.schoolClass.upsert({
      where: { name: schoolClass.name },
      create: {
        level: schoolClass.level,
        arm: schoolClass.arm,
        stream: schoolClass.stream,
        name: schoolClass.name,
        capacity: 35,
        formTeacherId: staffIds.get(schoolClass.formTeacher) ?? null,
      },
      update: {},
    });
    classIds.set(schoolClass.name, row.id);
  }

  // Teaching assignments: who teaches what.
  const teaches: { email: string; codes: string[]; classes: string[] }[] = [
    {
      email: 'k.adeyemi@novahill.example',
      codes: ['MTH', 'FMT'],
      classes: CLASSES.map((c) => c.name),
    },
    {
      email: 'f.ibrahim@novahill.example',
      codes: ['ENG', 'LIT'],
      classes: CLASSES.map((c) => c.name),
    },
    {
      email: 'o.nwosu@novahill.example',
      codes: ['BSC', 'PHY'],
      classes: CLASSES.map((c) => c.name),
    },
    {
      email: 'b.okoro@novahill.example',
      codes: ['ECO', 'BUS', 'COM'],
      classes: CLASSES.map((c) => c.name),
    },
  ];
  const rows: { userId: string; classId: string; subjectId: string }[] = [];
  for (const entry of teaches) {
    for (const name of entry.classes) {
      const schoolClass = CLASSES.find((c) => c.name === name) as ClassSeed;
      for (const code of entry.codes) {
        const subject = SUBJECTS.find((s) => s.code === code) as SubjectSeed;
        if (!offered(subject, schoolClass)) continue;
        rows.push({
          userId: staffIds.get(entry.email) as string,
          classId: classIds.get(name) as string,
          subjectId: subjectIds.get(code) as string,
        });
      }
    }
  }
  note(
    'teaching assignments',
    (await db.teachingAssignment.createMany({ data: rows, skipDuplicates: true })).count,
  );
  return { subjectIds, classIds };
};

// ── Students and results ─────────────────────────────────────────────────────

const FEMALE_NAMES = [
  'Adaobi',
  'Temitope',
  'Zainab',
  'Chiamaka',
  'Folasade',
  'Amina',
  'Ifeoma',
  'Oluwaseun',
  'Ngozi',
  'Aisha',
  'Morenike',
  'Ebunoluwa',
  'Kelechi',
  'Hauwa',
  'Ọlájùmọ̀kẹ́',
  'Ayọ̀mídé',
  'Uchenna',
  'Damilola',
];
const MALE_NAMES = [
  'Chukwuemeka',
  'Oluwatobi',
  'Ibrahim',
  'Babatunde',
  'Emeka',
  'Musa',
  'Ayodeji',
  'Ikenna',
  'Abdullahi',
  'Segun',
  'Tochukwu',
  'Usman',
  'Ṣọlá',
  'Kayọ̀dé',
  'Nnamdi',
  'Femi',
  'Obinna',
  'Yakubu',
];
const SURNAMES = [
  'Adeyemi',
  'Okafor',
  'Bello',
  'Eze',
  'Ogunleye',
  'Abubakar',
  'Nwachukwu',
  'Olawale',
  'Okeke',
  'Danjuma',
  'Afolabi',
  'Chukwu',
  'Lawal',
  'Ibekwe',
  'Ọlátúnjí',
  'Mohammed',
  'Akinola',
  'Obi',
  'Ajayi',
  'Usman',
  'Onyekachi',
  'Balogun',
  'Garba',
  'Ekwueme',
];
const HOUSES = ['Amber', 'Jade', 'Cobalt', 'Coral'];
const STUDENTS_PER_CLASS = 12;

const seedStudents = async (classIds: Map<string, string>) => {
  const defaultHash = await hashPassword(STUDENT_PASSWORD);
  const students: { id: string; className: string; ability: number }[] = [];
  let sequence = 0;

  for (const schoolClass of CLASSES) {
    const levelIndex = ['JSS1', 'JSS2', 'JSS3', 'SSS1', 'SSS2', 'SSS3'].indexOf(schoolClass.level);
    const entryYear = 2026 - levelIndex;
    for (let i = 0; i < STUDENTS_PER_CLASS; i += 1) {
      sequence += 1;
      const gender: Gender = rand() < 0.5 ? 'FEMALE' : 'MALE';
      const firstName = pick(gender === 'FEMALE' ? FEMALE_NAMES : MALE_NAMES);
      const lastName = pick(SURNAMES);
      const ability = rand();
      const admissionNumber = `NHC/${entryYear}/${String(sequence).padStart(4, '0')}`;
      const birthYear = 2026 - (11 + levelIndex) - (rand() < 0.3 ? 1 : 0);
      const dob = `${birthYear}-${String(between(1, 12)).padStart(2, '0')}-${String(between(1, 28)).padStart(2, '0')}`;
      const guardianFirst = pick(gender === 'FEMALE' ? MALE_NAMES : FEMALE_NAMES);
      // The first student in each class gets the demo portal password.
      const withPassword = i === 0;

      const existing = await db.student.findUnique({
        where: { admissionNumber },
        select: { id: true },
      });
      const row =
        existing ??
        (await db.student.create({
          data: {
            admissionNumber,
            firstName,
            lastName,
            gender,
            dateOfBirth: day(dob),
            classId: classIds.get(schoolClass.name) ?? null,
            house: pick(HOUSES),
            guardianName: `${gender === 'FEMALE' ? 'Mr.' : 'Mrs.'} ${guardianFirst} ${lastName}`,
            guardianPhone: `+234 80${between(2, 9)} ${between(100, 999)} ${between(1000, 9999)}`,
            guardianEmail: `parent.${sequence}@example.com`,
            address: `${between(1, 60)} ${pick(['Admiralty Way', 'Awolowo Road', 'Allen Avenue', 'Ogunlana Drive', 'Adeola Odeku Street'])}, Lagos`,
            passwordHash: withPassword ? defaultHash : null,
            mustChangePassword: !withPassword,
            enrolledOn: day(`${entryYear}-09-14`),
          },
          select: { id: true },
        }));
      if (!existing) note('students', 1);
      students.push({ id: row.id, className: schoolClass.name, ability });
    }
  }

  // Keep the admission-number counters ahead of every seeded number.
  for (const year of [2021, 2022, 2023, 2024, 2025, 2026]) {
    const prefix = `NHC/${year}/`;
    const rows = await db.student.findMany({
      where: { admissionNumber: { startsWith: prefix } },
      select: { admissionNumber: true },
    });
    const max = rows.reduce(
      (acc, row) =>
        Math.max(acc, Number.parseInt(row.admissionNumber.slice(prefix.length), 10) || 0),
      0,
    );
    await db.$executeRaw`INSERT INTO counters ("key", "value") VALUES (${`admission:${year}`}, ${max})
      ON CONFLICT ("key") DO UPDATE SET "value" = GREATEST(counters."value", EXCLUDED."value")`;
  }
  return students;
};

const seedScores = async (
  students: { id: string; className: string; ability: number }[],
  classIds: Map<string, string>,
  subjectIds: Map<string, string>,
  termIds: Map<string, string>,
  staffIds: Map<string, string>,
) => {
  const exams = staffIds.get('exams@novahill.example') ?? null;
  const fullTerms = ['2025/2026:FIRST', '2025/2026:SECOND', '2025/2026:THIRD'];
  const current = `${CURRENT.session}:${CURRENT.term}`;
  const rows: {
    studentId: string;
    subjectId: string;
    termId: string;
    classId: string;
    ca1: number | null;
    ca2: number | null;
    exam: number | null;
    total: number | null;
    grade: string | null;
    enteredById: string | null;
  }[] = [];

  // A separate PRNG so adding students never reshuffles everyone's scores.
  const scoreRand = mulberry32(7);
  const scaled = (max: number, ability: number) =>
    Math.max(
      0,
      Math.min(max, Math.round(max * (0.35 + ability * 0.5 + (scoreRand() - 0.5) * 0.3))),
    );

  for (const student of students) {
    const schoolClass = CLASSES.find((c) => c.name === student.className) as ClassSeed;
    const classId = classIds.get(student.className) as string;
    for (const subject of SUBJECTS.filter((s) => offered(s, schoolClass))) {
      const subjectId = subjectIds.get(subject.code) as string;
      for (const termKey of [...fullTerms, current]) {
        const ca1 = scaled(20, student.ability);
        const ca2 = scaled(20, student.ability);
        // Mid-term: the current term has tests but no exam yet, and only for
        // the core subjects, so the publish screen has real gaps to show.
        const isCurrent = termKey === current;
        if (isCurrent && !subject.isCore) continue;
        const exam = isCurrent ? null : scaled(60, student.ability);
        const { total, grade } = computeResult({ ca1, ca2, exam });
        rows.push({
          studentId: student.id,
          subjectId,
          termId: termIds.get(termKey) as string,
          classId,
          ca1,
          ca2,
          exam,
          total,
          grade,
          enteredById: exams,
        });
      }
    }
  }

  for (let i = 0; i < rows.length; i += 1000) {
    note(
      'score entries',
      (await db.scoreEntry.createMany({ data: rows.slice(i, i + 1000), skipDuplicates: true }))
        .count,
    );
  }

  // Last session's results are published for every class; the current term is not.
  const publications = [...classIds.values()].flatMap((classId) =>
    fullTerms.map((termKey) => ({
      classId,
      termId: termIds.get(termKey) as string,
      publishedById: exams,
    })),
  );
  note(
    'result publications',
    (await db.resultPublication.createMany({ data: publications, skipDuplicates: true })).count,
  );
};

// ── Website content ─────────────────────────────────────────────────────────

const NEWS = [
  {
    slug: 'waec-2026-results-96-percent-credits',
    title: 'Class of 2026: 96% earn five credits including English and Mathematics',
    excerpt:
      'Our SSS 3 students recorded the strongest WASSCE results in the school’s history, with eleven distinctions in Further Mathematics.',
    category: 'ACADEMICS',
    featured: true,
    publishedAt: '2026-08-21T10:00',
    body: `The West African Examinations Council released the 2026 WASSCE results this week, and the Class of 2026 has set a new standard for Novahill College.

Ninety-six per cent of our candidates earned credits in five or more subjects, including English Language and Mathematics, the threshold most Nigerian universities require. Eleven students earned an A1 in Further Mathematics, and the Science stream recorded no failures in Physics, Chemistry or Biology.

The principal thanked teachers for the Saturday revision clinics and parents for their steady support through a demanding year. "These results belong to students who showed up, asked questions and kept going," she said.

Results slips will be available from the Exams & Records office from Monday. Parents should bring the candidate's examination number.`,
  },
  {
    slug: 'robotics-team-lagos-stem-challenge',
    title: 'Robotics club takes gold at the Lagos State STEM Challenge',
    excerpt:
      'A team of five JSS 3 and SSS 1 students built a solar-powered irrigation rover that impressed the judges.',
    category: 'ACADEMICS',
    featured: false,
    publishedAt: '2026-10-30T09:00',
    body: `Our robotics club returned from the Lagos State STEM Challenge with the gold medal in the junior innovation category.

The five-member team designed a rover that measures soil moisture and waters crops from a small solar-charged tank. They wrote the control software in Python during after-school sessions in the ICT lab.

The team will represent Lagos at the national finals in Abuja in February. Well done to everyone involved.`,
  },
  {
    slug: 'inter-house-sports-2026-dates',
    title: 'Inter-house sports 2026: dates, venue and what to bring',
    excerpt:
      'Amber, Jade, Cobalt and Coral houses meet on Saturday 5 December. Parents are warmly invited.',
    category: 'SPORTS',
    featured: false,
    publishedAt: '2026-11-10T08:00',
    body: `This year's inter-house sports competition will hold on Saturday 5 December at the school field, starting at 9:00 a.m. with the march past.

Students should arrive by 7:30 a.m. in their house colours with a water bottle and a hat. Light refreshments will be available for sale.

Parents are warmly invited. Parking is available on the eastern field; please follow the instructions of the security team.`,
  },
  {
    slug: 'new-science-laboratories-open',
    title: 'Three new science laboratories open for the new session',
    excerpt:
      'Purpose-built biology, chemistry and physics labs give every senior science student hands-on practicals each week.',
    category: 'COMMUNITY',
    featured: false,
    publishedAt: '2026-09-18T12:00',
    body: `Students returned in September to three new science laboratories on the second floor of the Senior School block.

Each lab seats 36 students, with fume extraction in the chemistry lab and a dedicated preparation room. Every SSS science class now has at least two practical periods each week, in line with the WAEC practical syllabus.

We thank the PTA and the Old Students' Association for their generous support of the project.`,
  },
  {
    slug: 'cultural-day-celebrates-nigeria',
    title: 'Cultural Day celebrates the languages and food of Nigeria',
    excerpt:
      'From Ẹ̀yọ̀ masquerades to Tiv dances, students shared the traditions of their families.',
    category: 'ARTS',
    featured: false,
    publishedAt: '2026-10-02T15:00',
    body: `Independence week ended with our annual Cultural Day, when students and staff came dressed in traditional attire from across the federation.

Classes prepared stalls with dishes from their states, from ofada rice to tuwo shinkafa and miyan kuka. The JSS 2 drama group performed a short play in Yoruba, and the SSS 2 Humanities class led a quiz on Nigerian history.

Thank you to the parents who cooked, sewed and drummed with us.`,
  },
  {
    slug: 'admissions-open-2027-2028',
    title: 'Admissions are open for the 2027/2028 session',
    excerpt:
      'Applications for JSS 1 and SSS 1 are now open online. The first entrance assessment holds on Saturday 16 January.',
    category: 'ANNOUNCEMENT',
    featured: true,
    publishedAt: '2026-11-03T09:00',
    body: `We are now accepting applications for JSS 1 and SSS 1 for the 2027/2028 session, as well as a small number of transfer places in other classes.

Apply online in about ten minutes. You will receive a reference number by email straight away and can track the application on the website at any time.

The first entrance assessment holds on Saturday 16 January 2027. Applicants sit English, Mathematics and a short general paper.`,
  },
  {
    slug: 'draft-debate-team-report',
    title: 'Debate team reaches the state semi-finals',
    excerpt: 'Draft: awaiting photographs from the competition.',
    category: 'COMMUNITY',
    featured: false,
    publishedAt: null,
    body: 'Draft text. The debate team reached the semi-finals of the state competition. Photographs and quotes to follow before publication.',
  },
] as const;

const EVENTS = [
  {
    slug: 'pta-general-meeting-nov-2026',
    title: 'PTA general meeting',
    summary:
      'Termly meeting of the Parent-Teacher Association. Agenda: security, the new bus routes and the end-of-term programme.',
    location: 'School hall',
    category: 'PARENTS',
    startsAt: '2026-11-28T10:00',
    endsAt: '2026-11-28T12:30',
    allDay: false,
  },
  {
    slug: 'inter-house-sports-2026',
    title: 'Inter-house sports',
    summary:
      'Amber, Jade, Cobalt and Coral compete on the track and field. March past at 9:00 a.m.',
    location: 'School field',
    category: 'SPORTS',
    startsAt: '2026-12-05T09:00',
    endsAt: '2026-12-05T15:00',
    allDay: false,
  },
  {
    slug: 'carol-service-2026',
    title: 'Carol service and end-of-year concert',
    summary: 'Choir, orchestra and drama department performances for families.',
    location: 'School hall',
    category: 'CULTURAL',
    startsAt: '2026-12-09T16:00',
    endsAt: '2026-12-09T18:30',
    allDay: false,
  },
  {
    slug: 'first-term-ends-2026',
    title: 'First term ends',
    summary: 'Students close at 12:00 noon. Report cards are released on the portal.',
    location: 'Whole school',
    category: 'HOLIDAY',
    startsAt: '2026-12-11T00:00',
    endsAt: null,
    allDay: true,
  },
  {
    slug: 'second-term-resumes-2027',
    title: 'Second term resumes',
    summary: 'Boarders return on Sunday 10 January. Day students resume on Monday at 7:30 a.m.',
    location: 'Whole school',
    category: 'ACADEMIC',
    startsAt: '2027-01-11T00:00',
    endsAt: null,
    allDay: true,
  },
  {
    slug: 'entrance-assessment-jan-2027',
    title: 'Entrance assessment (first batch)',
    summary:
      'JSS 1 and SSS 1 applicants for 2027/2028 sit English, Mathematics and a general paper.',
    location: 'Junior School block',
    category: 'ADMISSIONS',
    startsAt: '2027-01-16T09:00',
    endsAt: '2027-01-16T12:00',
    allDay: false,
  },
  {
    slug: 'open-day-2027',
    title: 'Open day for prospective families',
    summary: 'Tour the campus, meet the teachers and see a science practical in action.',
    location: 'Main reception',
    category: 'ADMISSIONS',
    startsAt: '2027-01-23T10:00',
    endsAt: '2027-01-23T14:00',
    allDay: false,
  },
  {
    slug: 'independence-cultural-day-2026',
    title: 'Cultural day',
    summary: 'Students celebrated Independence with food, dance and drama from across Nigeria.',
    location: 'School field',
    category: 'CULTURAL',
    startsAt: '2026-10-02T10:00',
    endsAt: '2026-10-02T15:00',
    allDay: false,
  },
  {
    slug: 'mid-term-break-2026',
    title: 'Mid-term break',
    summary: 'Two days off for students. Staff training on Friday.',
    location: 'Whole school',
    category: 'HOLIDAY',
    startsAt: '2026-10-29T00:00',
    endsAt: '2026-10-30T23:59',
    allDay: true,
  },
] as const;

const seedContent = async (staffIds: Map<string, string>) => {
  const comms = staffIds.get('comms@novahill.example') ?? null;
  const principal = staffIds.get('principal@novahill.example') ?? null;

  for (const post of NEWS) {
    const exists = await db.newsPost.findUnique({
      where: { slug: post.slug },
      select: { id: true },
    });
    if (exists) continue;
    await db.newsPost.create({
      data: {
        slug: post.slug,
        title: post.title,
        excerpt: post.excerpt,
        body: post.body,
        category: post.category,
        featured: post.featured,
        status: post.publishedAt ? 'PUBLISHED' : 'DRAFT',
        publishedAt: post.publishedAt ? lagos(post.publishedAt) : null,
        authorId: post.category === 'ACADEMICS' ? principal : comms,
      },
    });
    note('news posts', 1);
  }

  for (const event of EVENTS) {
    const exists = await db.event.findUnique({ where: { slug: event.slug }, select: { id: true } });
    if (exists) continue;
    await db.event.create({
      data: {
        slug: event.slug,
        title: event.title,
        summary: event.summary,
        location: event.location,
        category: event.category,
        startsAt: lagos(event.startsAt),
        endsAt: event.endsAt ? lagos(event.endsAt) : null,
        allDay: event.allDay,
        createdById: comms,
      },
    });
    note('events', 1);
  }
};

const ANNOUNCEMENTS = [
  {
    title: 'Mid-term test timetable',
    body: 'Mid-term tests run from Monday 23 to Friday 27 November. Check the timetable on the notice board outside the staff room. Bring your own calculator for Mathematics and Physics.',
    className: null,
    pinned: true,
  },
  {
    title: 'Inter-house sports: rehearsal on Thursday',
    body: 'All students rehearse the march past on Thursday after lunch. Wear your house T-shirt and trainers.',
    className: null,
    pinned: false,
  },
  {
    title: 'SSS 3: WAEC registration documents',
    body: 'SSS 3 students must submit a passport photograph and a copy of their birth certificate to the Exams office by Friday.',
    className: 'SSS 3 Gold (Science)',
    pinned: true,
  },
  {
    title: 'JSS 1 Gold: library visit',
    body: 'Our class library period moves to Wednesday this week. Return any overdue books before then.',
    className: 'JSS 1 Gold',
    pinned: false,
  },
];

const seedAnnouncements = async (staffIds: Map<string, string>, classIds: Map<string, string>) => {
  const author = staffIds.get('exams@novahill.example') ?? null;
  for (const item of ANNOUNCEMENTS) {
    const exists = await db.announcement.findFirst({
      where: { title: item.title },
      select: { id: true },
    });
    if (exists) continue;
    await db.announcement.create({
      data: {
        title: item.title,
        body: item.body,
        pinned: item.pinned,
        classId: item.className ? (classIds.get(item.className) ?? null) : null,
        publishedAt: lagos('2026-11-16T08:00'),
        authorId: author,
      },
    });
    note('announcements', 1);
  }
};

const FEES = [
  {
    label: 'Tuition',
    group: 'JUNIOR',
    amountKobo: 48_500_000,
    frequency: 'PER_TERM',
    note: 'Includes textbooks and exercise books',
    sortOrder: 1,
  },
  {
    label: 'Tuition',
    group: 'SENIOR',
    amountKobo: 56_000_000,
    frequency: 'PER_TERM',
    note: 'Includes laboratory consumables',
    sortOrder: 1,
  },
  {
    label: 'Development levy',
    group: 'ALL',
    amountKobo: 5_000_000,
    frequency: 'PER_SESSION',
    note: null,
    sortOrder: 2,
  },
  {
    label: 'ICT and e-learning',
    group: 'ALL',
    amountKobo: 2_500_000,
    frequency: 'PER_TERM',
    note: null,
    sortOrder: 3,
  },
  {
    label: 'Lunch',
    group: 'ALL',
    amountKobo: 9_000_000,
    frequency: 'PER_TERM',
    note: 'Optional for day students',
    sortOrder: 4,
  },
  {
    label: 'School bus',
    group: 'ALL',
    amountKobo: 12_000_000,
    frequency: 'PER_TERM',
    note: 'Optional; price depends on route',
    sortOrder: 5,
  },
  {
    label: 'Application and entrance assessment',
    group: 'ALL',
    amountKobo: 1_500_000,
    frequency: 'ONE_TIME',
    note: 'Paid when your child sits the assessment',
    sortOrder: 0,
  },
] as const;

const seedFees = async () => {
  for (const fee of FEES) {
    const exists = await db.feeItem.findFirst({
      where: { label: fee.label, group: fee.group },
      select: { id: true },
    });
    if (exists) continue;
    await db.feeItem.create({ data: { ...fee } });
    note('fee items', 1);
  }
};

// ── Admissions and messages ─────────────────────────────────────────────────

const APPLICATION_STATUSES = [
  'SUBMITTED',
  'SUBMITTED',
  'UNDER_REVIEW',
  'UNDER_REVIEW',
  'EXAM_SCHEDULED',
  'EXAM_SCHEDULED',
  'OFFERED',
  'OFFERED',
  'DECLINED',
  'SUBMITTED',
  'UNDER_REVIEW',
  'WITHDRAWN',
  'SUBMITTED',
  'EXAM_SCHEDULED',
] as const;

const seedApplications = async (staffIds: Map<string, string>) => {
  const reviewer = staffIds.get('admissions@novahill.example') ?? null;
  const appRand = mulberry32(42);
  const appPick = <T>(items: readonly T[]): T => items[Math.floor(appRand() * items.length)] as T;

  for (let i = 0; i < APPLICATION_STATUSES.length; i += 1) {
    const status = APPLICATION_STATUSES[i] as (typeof APPLICATION_STATUSES)[number];
    const reference = `NHC-27-${String(i + 1).padStart(5, '0')}`;
    const gender: Gender = appRand() < 0.5 ? 'FEMALE' : 'MALE';
    const firstName = appPick(gender === 'FEMALE' ? FEMALE_NAMES : MALE_NAMES);
    const lastName = appPick(SURNAMES);
    const entryLevel: ClassLevel = i % 4 === 3 ? 'SSS1' : 'JSS1';
    const preferredStream: Stream =
      entryLevel === 'SSS1' ? appPick(['SCIENCE', 'COMMERCIAL', 'HUMANITIES'] as const) : 'GENERAL';
    // Spread submissions over the last six months for the dashboard chart.
    const createdAt = new Date(Date.UTC(2026, 5 + (i % 6), 3 + ((i * 5) % 24), 10));

    const exists = await db.application.findUnique({ where: { reference }, select: { id: true } });
    if (exists) continue;

    const history: { fromStatus: string | null; toStatus: string }[] = [
      { fromStatus: null, toStatus: 'SUBMITTED' },
    ];
    const path: Record<string, string[]> = {
      SUBMITTED: [],
      UNDER_REVIEW: ['UNDER_REVIEW'],
      EXAM_SCHEDULED: ['UNDER_REVIEW', 'EXAM_SCHEDULED'],
      OFFERED: ['UNDER_REVIEW', 'EXAM_SCHEDULED', 'OFFERED'],
      DECLINED: ['UNDER_REVIEW', 'EXAM_SCHEDULED', 'DECLINED'],
      WITHDRAWN: ['WITHDRAWN'],
    };
    let previous = 'SUBMITTED';
    for (const step of path[status] ?? []) {
      history.push({ fromStatus: previous, toStatus: step });
      previous = step;
    }

    await db.application.create({
      data: {
        reference,
        status,
        entryLevel,
        preferredStream,
        sessionLabel: '2027/2028',
        firstName,
        lastName,
        gender,
        dateOfBirth: day(
          entryLevel === 'JSS1'
            ? `2015-0${1 + (i % 9)}-1${i % 9}`
            : `2012-0${1 + (i % 9)}-1${i % 9}`,
        ),
        previousSchool: appPick([
          'Bright Stars Nursery & Primary School',
          'Corona School, Ikoyi',
          'Grace Children School',
          'Holy Child Primary School',
          'Lekki British Primary',
        ]),
        lastClassCompleted: entryLevel === 'JSS1' ? 'Primary 5' : 'JSS 3',
        guardianName: `${gender === 'FEMALE' ? 'Mr.' : 'Mrs.'} ${appPick(SURNAMES)} ${lastName}`,
        guardianRelationship: appPick(['Father', 'Mother', 'Guardian']),
        guardianPhone: `+234 81${(i % 8) + 1} 555 ${String(1000 + i * 37).slice(0, 4)}`,
        guardianEmail: `applicant.parent${i + 1}@example.com`,
        address: `${10 + i} Bourdillon Road, Ikoyi, Lagos`,
        stateOfOrigin: appPick([
          'Lagos',
          'Ogun',
          'Enugu',
          'Kano',
          'Rivers',
          'Oyo',
          'Anambra',
          'Kaduna',
        ]),
        howHeard: appPick(['Friend or family', 'Website', 'Church or mosque', 'Social media']),
        examDate:
          status === 'EXAM_SCHEDULED' || status === 'OFFERED' || status === 'DECLINED'
            ? lagos('2027-01-16T09:00')
            : null,
        decidedAt: status === 'OFFERED' || status === 'DECLINED' ? createdAt : null,
        createdAt,
        events: {
          create: history.map((entry, index) => ({
            fromStatus: entry.fromStatus as never,
            toStatus: entry.toStatus as never,
            note: index === 0 ? 'Submitted online' : null,
            actorId: index === 0 ? null : reviewer,
            createdAt: new Date(createdAt.getTime() + index * 86_400_000 * 3),
          })),
        },
      },
    });
    note('applications', 1);
  }
  await db.$executeRaw`INSERT INTO counters ("key", "value") VALUES ('application:2027/2028', ${APPLICATION_STATUSES.length})
    ON CONFLICT ("key") DO UPDATE SET "value" = GREATEST(counters."value", EXCLUDED."value")`;
};

const MESSAGES = [
  {
    name: 'Mrs. Funmilayo Ogunbiyi',
    email: 'funmi.ogunbiyi@example.com',
    topic: 'VISIT',
    subject: 'Can we tour the school on a Saturday?',
    body: 'Good afternoon. My husband and I both work during the week. Is it possible to visit the school on a Saturday morning before the entrance assessment? Thank you.',
    status: 'NEW',
  },
  {
    name: 'Mr. Kingsley Obi',
    email: 'kingsley.obi@example.com',
    topic: 'FEES',
    subject: 'Paying fees in two instalments',
    body: 'Please can SSS 1 fees be paid in two instalments within the term? I would like to know the deadlines before I accept the offer for my son.',
    status: 'NEW',
  },
  {
    name: 'Hajiya Rakiya Sani',
    email: 'rakiya.sani@example.com',
    topic: 'ADMISSIONS',
    subject: 'Transfer into JSS 2 in January',
    body: 'We are relocating from Kano to Lagos in December. Is there space for a transfer into JSS 2 for the second term? My daughter is currently top of her class.',
    status: 'READ',
  },
  {
    name: 'Dr. Tolu Akande',
    email: 'tolu.akande@example.com',
    topic: 'ACADEMICS',
    subject: 'Further Mathematics for SSS 1',
    body: 'Does the school offer Further Mathematics from SSS 1, and is it open to students in the Commercial stream? Thank you for your help.',
    status: 'RESOLVED',
  },
] as const;

const seedMessages = async () => {
  for (const message of MESSAGES) {
    const exists = await db.contactMessage.findFirst({
      where: { email: message.email, subject: message.subject },
      select: { id: true },
    });
    if (exists) continue;
    await db.contactMessage.create({ data: { ...message } });
    note('contact messages', 1);
  }
};

const seedSettings = async () => {
  const exists = await db.setting.findUnique({
    where: { key: 'school.profile' },
    select: { id: true },
  });
  if (exists) return;
  await db.setting.create({
    data: {
      key: 'school.profile',
      value: {
        schoolName: 'Novahill College',
        shortName: 'Novahill',
        motto: 'Knowledge, Character, Service',
        address: '14 Unity Crescent, Lekki Phase 1, Lagos',
        phone: '+234 803 000 0000',
        email: 'admissions@novahill.example',
        principalName: 'Mrs. Adaeze Okonkwo',
        foundedYear: 2004,
        admissionsOpen: true,
        admissionsSession: '2027/2028',
        studentCount: 840,
        teacherCount: 64,
        waecCreditRate: 96,
        clubCount: 28,
      },
    },
  });
  note('settings', 1);
};

// ── Run ─────────────────────────────────────────────────────────────────────

const fingerprint = async () => {
  const tables = [
    'users',
    'roles',
    'permissions',
    'role_permissions',
    'user_roles',
    'students',
    'score_entries',
    'result_publications',
    'applications',
    'application_events',
    'news_posts',
    'events',
    'announcements',
    'fee_items',
    'contact_messages',
    'teaching_assignments',
    'school_classes',
    'subjects',
    'terms',
    'settings',
    ...EXTRA_FINGERPRINT_TABLES,
  ];
  const out: string[] = [];
  for (const table of tables) {
    const rows = await db.$queryRawUnsafe<{ n: bigint }[]>(
      `SELECT count(*)::bigint AS n FROM "${table}"`,
    );
    out.push(`${table}=${rows[0]?.n ?? 0}`);
  }
  return out.join(' ');
};

const main = async () => {
  const started = Date.now();
  await seedAccessControl();
  const staffIds = await seedStaff();
  const termIds = await seedTerms();
  const { subjectIds, classIds } = await seedStructure(staffIds);
  const students = await seedStudents(classIds);
  await seedScores(students, classIds, subjectIds, termIds, staffIds);
  await seedContent(staffIds);
  await seedAnnouncements(staffIds, classIds);
  await seedFees();
  await seedApplications(staffIds);
  await seedMessages();
  await seedSettings();
  await seedExtras(db, { note, hashPassword, isProduction });
  const history = await syncClassHistory(db);
  note('class history', history.created);

  const written = Object.entries(counts).filter(([, n]) => n > 0);
  console.info(`Seed finished in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
  console.info(
    written.length === 0
      ? 'Nothing new to write: the database was already at the target state.'
      : `Created: ${written.map(([k, n]) => `${k} ${n}`).join(', ')}`,
  );
  console.info(`FINGERPRINT ${await fingerprint()}`);
  if (!isProduction) {
    console.info(`\nStaff sign-in (all seeded staff): password ${STAFF_PASSWORD}`);
    console.info(
      '  admin@novahill.example (Super Admin), principal@, exams@, admissions@, comms@, k.adeyemi@ (teacher)',
    );
    console.info(
      `Student portal: NHC/2026/0001 with password ${STUDENT_PASSWORD} (first student in each class has it)`,
    );
    console.info(
      `Parent portal: parent@novahill.example with password ${PARENT_PASSWORD} (two children)`,
    );
  }
};

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
