import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '@/lib/api/errors';
import { db } from '@/lib/db';
import { runLaunchChecks } from '@/server/launch-service';
import { previewRetention, runRetention } from '@/server/privacy-service';
import { setUserRoles } from '@/server/user-service';
import { SYSTEM_ACTOR } from '@/server/types';

import { createAcademics, createStaff, resetDatabase } from './helpers';

const sent: { to: string; subject: string; text: string }[] = [];
vi.mock('@/lib/mailer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mailer')>()),
  sendMail: async (message: { to: string; subject: string; text: string }) => {
    sent.push(message);
  },
}));

const yearsAgo = (years: number) => {
  const date = new Date();
  date.setUTCFullYear(date.getUTCFullYear() - years);
  return date;
};

const makeApplication = (reference: string, createdAt: Date, status = 'DECLINED' as const) =>
  db.application.create({
    data: {
      reference,
      status,
      entryLevel: 'JSS1',
      sessionLabel: '2024/2025',
      firstName: 'Tolu',
      lastName: 'Ade',
      gender: 'MALE',
      dateOfBirth: new Date('2013-06-15'),
      previousSchool: 'Bright Stars',
      guardianName: 'Mr Ade',
      guardianRelationship: 'Father',
      guardianPhone: '08031112222',
      guardianEmail: `${reference.toLowerCase()}@example.com`,
      address: '1 Allen Avenue, Ikeja',
      medicalNotes: 'Asthma',
      howHeard: 'Instagram',
      createdAt,
    },
  });

describe('data retention (recommendation 15)', () => {
  beforeEach(async () => {
    await resetDatabase();
    sent.length = 0;
  });

  it('anonymises old unsuccessful applications and keeps statistics', async () => {
    const { actor } = await createStaff('principal');
    const old = await makeApplication('NHC-24-00001', yearsAgo(3));
    const recent = await makeApplication('NHC-26-00002', new Date());

    expect((await previewRetention(actor)).applications).toBe(1);
    const result = await runRetention(actor);
    expect(result.applicationsAnonymised).toBe(1);

    const wiped = await db.application.findUniqueOrThrow({ where: { id: old.id } });
    expect(wiped.firstName).toBe('Removed');
    expect(wiped.guardianEmail).toBe(`removed+${old.id}@invalid.example`);
    expect(wiped.medicalNotes).toBeNull();
    expect(wiped.anonymisedAt).not.toBeNull();
    // Statistics survive: level, outcome, source and birth year.
    expect(wiped.entryLevel).toBe('JSS1');
    expect(wiped.status).toBe('DECLINED');
    expect(wiped.howHeard).toBe('Instagram');
    expect(wiped.dateOfBirth.toISOString().slice(0, 10)).toBe('2013-01-01');

    const kept = await db.application.findUniqueOrThrow({ where: { id: recent.id } });
    expect(kept.firstName).toBe('Tolu');

    // Running again finds nothing new: the clean-up is idempotent.
    expect((await runRetention(actor)).applicationsAnonymised).toBe(0);
  });

  it('never touches an application that led to enrolment', async () => {
    const { actor } = await createStaff('principal');
    const { jssGold } = await createAcademics();
    const enrolled = await makeApplication('NHC-23-00009', yearsAgo(4), 'ADMITTED' as never);
    await db.student.create({
      data: {
        admissionNumber: 'NHC/2023/0099',
        firstName: 'Tolu',
        lastName: 'Ade',
        gender: 'MALE',
        dateOfBirth: new Date('2013-06-15'),
        classId: jssGold.id,
        guardianName: 'Mr Ade',
        guardianPhone: '08031112222',
        applicationId: enrolled.id,
      },
    });
    await runRetention(actor);
    const row = await db.application.findUniqueOrThrow({ where: { id: enrolled.id } });
    expect(row.firstName).toBe('Tolu');
    expect(row.anonymisedAt).toBeNull();
  });

  it('deletes old contact messages and writes one audit entry', async () => {
    await db.contactMessage.create({
      data: {
        name: 'Old',
        email: 'old@example.com',
        subject: 'Hi',
        body: 'x'.repeat(30),
        createdAt: yearsAgo(2),
      },
    });
    await db.contactMessage.create({
      data: { name: 'New', email: 'new@example.com', subject: 'Hi', body: 'x'.repeat(30) },
    });
    const result = await runRetention(SYSTEM_ACTOR, { scheduled: true });
    expect(result.messagesDeleted).toBe(1);
    expect(await db.contactMessage.count()).toBe(1);
    const audit = await db.auditLog.findFirstOrThrow({ where: { action: 'RETENTION_RUN' } });
    expect(audit.actorType).toBe('SYSTEM');
    expect(audit.entityLabel).toBe('Scheduled clean-up');
  });

  it('refuses a manual run without privacy.manage', async () => {
    const { actor } = await createStaff('teacher');
    await expect(runRetention(actor)).rejects.toBeInstanceOf(AppError);
  });
});

describe('launch checklist (recommendation 6)', () => {
  beforeEach(resetDatabase);

  it('flags active sample staff accounts and the console mail transport', async () => {
    const { actor } = await createStaff('principal', { email: 'admin@novahill.example' });
    const checks = await runLaunchChecks(actor);
    const byId = Object.fromEntries(checks.map((check) => [check.id, check]));
    expect(byId['sample-staff']?.status).not.toBe('ok');
    expect(byId['mail']?.status).not.toBe('ok');
    expect(byId['school-profile']?.status).not.toBe('ok');
  });
});

describe('security alerts (recommendation 17)', () => {
  beforeEach(async () => {
    await resetDatabase();
    sent.length = 0;
  });

  it('emails every Super Admin when someone changes roles', async () => {
    const { user: root } = await createStaff('super_admin', { email: 'root@school.test' });
    const { actor } = await createStaff('principal');
    const { user: teacher } = await createStaff('teacher');
    await setUserRoles(actor, teacher.id, { roleKeys: ['teacher', 'communications'] });
    const alert = sent.find((message) => message.to === root.email);
    expect(alert?.subject).toMatch(/roles changed/);
    expect(alert?.text).toContain(actor.label);
  });
});
