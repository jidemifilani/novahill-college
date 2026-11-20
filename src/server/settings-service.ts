import 'server-only';
import { parseWith } from '@/lib/api/validate';

import { cache } from 'react';

import { diffSnapshots, recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { settingsSchema } from '@/lib/validation/admin';
import { assertCan } from '@/lib/rbac/guard';

import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * The school profile: one validated JSON document under `school.profile`.
 * Every page reads it, so it is cached per request. Missing or invalid stored
 * values fall back to the defaults field by field, so a bad edit can never
 * take the website down.
 */

export const SCHOOL_PROFILE_KEY = 'school.profile';

export type SchoolProfile = {
  schoolName: string;
  shortName: string;
  motto: string;
  address: string;
  phone: string;
  email: string;
  principalName: string;
  foundedYear: number;
  admissionsOpen: boolean;
  admissionsSession: string;
  studentCount: number;
  teacherCount: number;
  waecCreditRate: number;
  clubCount: number;
};

export const DEFAULT_SCHOOL_PROFILE: SchoolProfile = {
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
};

const coerce = (stored: unknown): SchoolProfile => {
  const merged = {
    ...DEFAULT_SCHOOL_PROFILE,
    ...(typeof stored === 'object' && stored ? stored : {}),
  };
  const parsed = settingsSchema.safeParse(merged);
  return parsed.success ? parsed.data : DEFAULT_SCHOOL_PROFILE;
};

export const getSchoolProfile = cache(async (): Promise<SchoolProfile> => {
  const row = await db.setting.findUnique({
    where: { key: SCHOOL_PROFILE_KEY },
    select: { value: true },
  });
  return coerce(row?.value);
});

export const updateSchoolProfile = async (
  actor: ServiceActor,
  input: unknown,
): Promise<SchoolProfile> => {
  assertCan(actor, 'setting.update');
  const next = parseWith(settingsSchema, input);

  return db.$transaction(async (tx) => {
    const existing = await tx.setting.findUnique({
      where: { key: SCHOOL_PROFILE_KEY },
      select: { value: true },
    });
    const before = coerce(existing?.value);

    await tx.setting.upsert({
      where: { key: SCHOOL_PROFILE_KEY },
      create: { key: SCHOOL_PROFILE_KEY, value: next, updatedById: actor.id },
      update: { value: next, updatedById: actor.id },
    });

    const diff = diffSnapshots(before, next);
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'SETTING_UPDATED',
        entityType: 'Setting',
        entityId: SCHOOL_PROFILE_KEY,
        entityLabel: 'School profile',
        before: diff.before,
        after: diff.after,
        ...auditContextFor(actor),
      },
      tx,
    );
    return next;
  });
};
