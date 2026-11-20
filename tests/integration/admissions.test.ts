import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError, ConflictError, RateLimitError, ValidationError } from '@/lib/api/errors';
import { verifyPassword } from '@/lib/auth/password';
import { db } from '@/lib/db';
import { parseWith } from '@/lib/api/validate';
import { applicationSchema } from '@/lib/validation/public';
import {
  enrollApplicant,
  findApplicationStatus,
  submitApplication,
  updateApplicationStatus,
} from '@/server/application-service';

import { context, createAcademics, createStaff, resetDatabase } from './helpers';

vi.mock('@/lib/mailer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mailer')>()),
  sendMail: async () => undefined,
}));

const application = (overrides: Record<string, unknown> = {}) =>
  parseWith(applicationSchema, {
    entryLevel: 'JSS1',
    preferredStream: 'GENERAL',
    firstName: 'Ọlámídé',
    middleName: '',
    lastName: 'Ṣóyínká',
    gender: 'FEMALE',
    dateOfBirth: `${new Date().getUTCFullYear() - 11}-03-14`,
    previousSchool: 'Grace Children School',
    lastClassCompleted: 'Primary 5',
    guardianName: 'Mrs. Bísí Ṣóyínká',
    guardianRelationship: 'Mother',
    guardianPhone: '0803 123 4567',
    guardianEmail: 'bisi@example.com',
    address: '5 Admiralty Way, Lekki, Lagos',
    stateOfOrigin: 'Ogun',
    medicalNotes: '',
    howHeard: '',
    consent: true,
    website: '',
    ...overrides,
  });

let ipCounter = 0;
const freshIp = () => {
  ipCounter += 1;
  return context(`10.0.0.${ipCounter}`);
};

describe('online admissions', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('gives each application a sequential reference and an audit entry', async () => {
    const first = await submitApplication(application(), freshIp());
    const second = await submitApplication(
      application({ firstName: 'Tolu', guardianEmail: 'tolu.parent@example.com' }),
      freshIp(),
    );
    expect(first.reference).toBe('NHC-27-00001');
    expect(second.reference).toBe('NHC-27-00002');
    expect(
      await db.auditLog.count({
        where: { action: 'SUBMITTED', entityType: 'Application', actorType: 'PUBLIC' },
      }),
    ).toBe(2);
  });

  it('rejects a duplicate application for the same child', async () => {
    await submitApplication(application(), freshIp());
    await expect(submitApplication(application(), freshIp())).rejects.toBeInstanceOf(ConflictError);
  });

  it('rate-limits repeated submissions from one address', async () => {
    const ip = context('10.9.9.9');
    for (let index = 0; index < 5; index += 1) {
      await submitApplication(
        application({
          firstName: `Child${'abcde'[index]}`,
          guardianEmail: `p${index}@example.com`,
        }),
        ip,
      );
    }
    await expect(
      submitApplication(application({ firstName: 'Childf', guardianEmail: 'p9@example.com' }), ip),
    ).rejects.toBeInstanceOf(RateLimitError);
  });

  it('shows status only to someone with both the reference and the email', async () => {
    const { reference } = await submitApplication(application(), freshIp());
    const status = await findApplicationStatus(reference, 'bisi@example.com', freshIp());
    expect(status.statusLabel).toBe('Submitted');
    await expect(
      findApplicationStatus(reference, 'someone@example.com', freshIp()),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('enforces the review workflow and enrols an offered applicant in one step', async () => {
    const fx = await createAcademics();
    const { actor } = await createStaff('admissions_officer');
    const { reference } = await submitApplication(application(), freshIp());
    const record = await db.application.findUniqueOrThrow({ where: { reference } });

    await expect(
      updateApplicationStatus(actor, record.id, { status: 'ADMITTED' }),
    ).rejects.toBeInstanceOf(ValidationError);
    await updateApplicationStatus(actor, record.id, {
      status: 'UNDER_REVIEW',
      note: 'Documents complete',
    });
    await updateApplicationStatus(actor, record.id, { status: 'OFFERED' });

    const created = await enrollApplicant(actor, record.id, fx.jssBlue.id);
    expect(created.admissionNumber).toMatch(/^NHC\/\d{4}\/\d{4}$/);
    const student = await db.student.findUniqueOrThrow({ where: { id: created.id } });
    expect(student.applicationId).toBe(record.id);
    expect(student.mustChangePassword).toBe(true);
    expect(await verifyPassword(created.temporaryPassword, student.passwordHash ?? '')).toBe(true);
    expect((await db.application.findUniqueOrThrow({ where: { id: record.id } })).status).toBe(
      'ADMITTED',
    );

    await expect(enrollApplicant(actor, record.id, fx.jssBlue.id)).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it('refuses to enrol into a full class', async () => {
    const fx = await createAcademics();
    const { actor } = await createStaff('admissions_officer');
    // JSS 1 Gold has capacity 3 and two students; fill it.
    await db.student.update({ where: { id: fx.chidi.id }, data: { classId: fx.jssGold.id } });
    const { reference } = await submitApplication(application(), freshIp());
    const record = await db.application.findUniqueOrThrow({ where: { reference } });
    await db.application.update({ where: { id: record.id }, data: { status: 'OFFERED' } });
    await expect(enrollApplicant(actor, record.id, fx.jssGold.id)).rejects.toBeInstanceOf(
      ConflictError,
    );
  });
});
