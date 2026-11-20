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

// ── Run ─────────────────────────────────────────────────────────────────────

export const EXTRA_FINGERPRINT_TABLES = ['guardians', 'guardian_students'];

export const seedExtras = async (db: PrismaClient, helpers: SeedHelpers) => {
  await seedParents(db, helpers);
};
