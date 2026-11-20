import { hashPassword } from '@/lib/auth/password';
import { db } from '@/lib/db';
import {
  ALL_PERMISSION_KEYS,
  PERMISSIONS,
  ROLE_PRESETS,
  resolvePresetPermissions,
  splitPermission,
} from '@/lib/rbac/permissions';
import type { ClassLevel, Stream } from '@/generated/prisma/enums';
import type { ServiceActor } from '@/server/types';

import { truncateAll } from './setup';

/** Fixtures that create real rows, so tests exercise the same paths as the app. */

export const PASSWORD = 'kola-nut-sunrise-42';

export const resetDatabase = async () => {
  await truncateAll();
  for (const key of ALL_PERMISSION_KEYS) {
    const { resource, action } = splitPermission(key);
    await db.permission.create({ data: { key, resource, action, group: PERMISSIONS[key].group } });
  }
  const ids = new Map(
    (await db.permission.findMany({ select: { id: true, key: true } })).map((p) => [p.key, p.id]),
  );
  for (const preset of ROLE_PRESETS) {
    const role = await db.role.create({
      data: { key: preset.key, name: preset.name, level: preset.level, isSystem: preset.isSystem },
    });
    await db.rolePermission.createMany({
      data: resolvePresetPermissions(preset).map((key) => ({
        roleId: role.id,
        permissionId: ids.get(key) as string,
      })),
    });
  }
};

let staffCounter = 0;

export const createStaff = async (
  roleKey: string,
  overrides: { email?: string; status?: 'ACTIVE' | 'SUSPENDED' } = {},
) => {
  staffCounter += 1;
  const preset = ROLE_PRESETS.find((role) => role.key === roleKey);
  if (!preset) throw new Error(`Unknown role ${roleKey}`);
  const role = await db.role.findUniqueOrThrow({ where: { key: roleKey } });
  const user = await db.user.create({
    data: {
      email: overrides.email ?? `staff${staffCounter}@school.test`,
      firstName: 'Test',
      lastName: `Person${staffCounter}`,
      passwordHash: await hashPassword(PASSWORD),
      status: overrides.status ?? 'ACTIVE',
      roles: { create: { roleId: role.id } },
    },
  });
  const actor: ServiceActor = {
    id: user.id,
    label: user.email,
    permissions: resolvePresetPermissions(preset),
    roleKeys: [preset.key],
    level: preset.level,
    ipAddress: '203.0.113.10',
    requestId: `test-${staffCounter}`,
  };
  return { user, actor };
};

export const createAcademics = async () => {
  const session = await db.academicSession.create({
    data: {
      name: '2026/2027',
      startsOn: new Date('2026-09-14'),
      endsOn: new Date('2027-07-23'),
      isCurrent: true,
    },
  });
  const term = await db.term.create({
    data: {
      sessionId: session.id,
      name: 'FIRST',
      startsOn: new Date('2026-09-14'),
      endsOn: new Date('2026-12-11'),
      isCurrent: true,
    },
  });
  const makeClass = (level: ClassLevel, arm: string, stream: Stream, name: string) =>
    db.schoolClass.create({ data: { level, arm, stream, name, capacity: 3 } });
  const jssGold = await makeClass('JSS1', 'Gold', 'GENERAL', 'JSS 1 Gold');
  const jssBlue = await makeClass('JSS1', 'Blue', 'GENERAL', 'JSS 1 Blue');
  const maths = await db.subject.create({
    data: { code: 'MTH', name: 'Mathematics', levels: ['JSS1'], streams: [], isCore: true },
  });
  const english = await db.subject.create({
    data: { code: 'ENG', name: 'English Language', levels: ['JSS1'], streams: [], isCore: true },
  });
  const physics = await db.subject.create({
    data: { code: 'PHY', name: 'Physics', levels: ['SSS1'], streams: ['SCIENCE'] },
  });

  let sequence = 0;
  const makeStudent = async (classId: string, firstName: string) => {
    sequence += 1;
    return db.student.create({
      data: {
        admissionNumber: `NHC/2026/${String(sequence).padStart(4, '0')}`,
        firstName,
        lastName: 'Test',
        gender: 'FEMALE',
        dateOfBirth: new Date('2015-01-01'),
        classId,
        guardianName: 'Parent',
        guardianPhone: '08030000000',
        passwordHash: await hashPassword(PASSWORD),
        mustChangePassword: false,
      },
    });
  };
  const ada = await makeStudent(jssGold.id, 'Ada');
  const bola = await makeStudent(jssGold.id, 'Bola');
  const chidi = await makeStudent(jssBlue.id, 'Chidi');
  return { session, term, jssGold, jssBlue, maths, english, physics, ada, bola, chidi };
};

export const context = (ip = '203.0.113.50') => ({ ipAddress: ip, userAgent: 'vitest' });
