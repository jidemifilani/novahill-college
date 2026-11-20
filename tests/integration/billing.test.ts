import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AppError,
  ConflictError,
  PreconditionFailedError,
  ValidationError,
} from '@/lib/api/errors';
import { db } from '@/lib/db';
import type { CurrentGuardian } from '@/lib/auth/current-user';
import { bookAssessment, uploadApplicationDocument } from '@/server/applicant-service';
import { issueInvoices, recordManualPayment, voidInvoice } from '@/server/billing-service';
import { confirmPayment, startApplicantPayment, startFeePayment } from '@/server/payment-service';
import { simulateCheckout } from '@/server/payments/gateway';

import { createAcademics, createStaff, resetDatabase } from './helpers';

vi.mock('@/lib/mailer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mailer')>()),
  sendMail: async () => undefined,
}));

const fees = async () => {
  await db.feeItem.createMany({
    data: [
      {
        label: 'Tuition (junior)',
        group: 'JUNIOR',
        amountKobo: 50_000_00,
        frequency: 'PER_TERM',
        sortOrder: 1,
      },
      {
        label: 'Tuition (senior)',
        group: 'SENIOR',
        amountKobo: 60_000_00,
        frequency: 'PER_TERM',
        sortOrder: 2,
      },
      {
        label: 'Development levy',
        group: 'ALL',
        amountKobo: 10_000_00,
        frequency: 'PER_SESSION',
        sortOrder: 3,
      },
      {
        label: 'Uniform',
        group: 'ALL',
        amountKobo: 25_000_00,
        frequency: 'ONE_TIME',
        sortOrder: 4,
      },
    ],
  });
};

const guardianFor = async (studentId: string): Promise<CurrentGuardian> => {
  const guardian = await db.guardian.create({
    data: {
      email: `p${studentId.slice(0, 6)}@example.com`,
      firstName: 'Pat',
      lastName: 'Parent',
      status: 'ACTIVE',
    },
  });
  await db.guardianStudent.create({
    data: { guardianId: guardian.id, studentId, relationship: 'Mother' },
  });
  return {
    id: guardian.id,
    email: guardian.email,
    firstName: 'Pat',
    lastName: 'Parent',
    fullName: 'Pat Parent',
    phone: null,
    preferredChannel: 'EMAIL',
    sessionId: 'test',
    childIds: [studentId],
  };
};

describe('invoices (recommendation 23)', () => {
  beforeEach(resetDatabase);

  it('builds each invoice from the fee schedule and is safe to run twice', async () => {
    const { actor } = await createStaff('bursar');
    const { term, ada } = await createAcademics();
    await fees();
    const first = await issueInvoices(actor, {
      termId: term.id,
      classId: '',
      dueDate: '2026-09-30',
    });
    expect(first.issued).toBe(3);
    const invoice = await db.invoice.findUniqueOrThrow({
      where: { studentId_termId: { studentId: ada.id, termId: term.id } },
      include: { lines: true },
    });
    // Junior tuition + per-session levy in the first term; the uniform only for new students.
    expect(invoice.lines.map((line) => line.label).sort()).toEqual(
      ['Development levy', 'Tuition (junior)', 'Uniform'].sort(),
    );
    expect(invoice.totalKobo).toBe(85_000_00);
    expect(invoice.number).toMatch(/^INV-2627-\d{5}$/);

    const second = await issueInvoices(actor, {
      termId: term.id,
      classId: '',
      dueDate: '2026-09-30',
    });
    expect(second.issued).toBe(0);
    expect(await db.invoice.count()).toBe(3);
  });

  it('records part payments, refuses overpayment and blocks cancelling a paid invoice', async () => {
    const { actor } = await createStaff('bursar');
    const { term, ada } = await createAcademics();
    await fees();
    await issueInvoices(actor, { termId: term.id, classId: '', dueDate: '2026-09-30' });
    const invoice = await db.invoice.findFirstOrThrow({ where: { studentId: ada.id } });

    await expect(
      recordManualPayment(actor, {
        invoiceId: invoice.id,
        amountNaira: 999_999,
        method: 'CASH',
        paidOn: '2026-09-20',
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    const payment = await recordManualPayment(actor, {
      invoiceId: invoice.id,
      amountNaira: 40_000,
      method: 'BANK_TRANSFER',
      providerReference: 'TRF123',
      paidOn: '2026-09-20',
    });
    expect(payment.receiptNumber).toMatch(/^RCT-2627-\d{5}$/);
    const after = await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
    expect(after.status).toBe('PART_PAID');
    expect(after.paidKobo).toBe(40_000_00);

    await expect(
      voidInvoice(actor, invoice.id, { reason: 'Issued by mistake' }),
    ).rejects.toBeInstanceOf(PreconditionFailedError);
  });

  it('keeps the bursary away from staff without invoice permissions', async () => {
    const { actor } = await createStaff('teacher');
    const { term } = await createAcademics();
    await expect(
      issueInvoices(actor, { termId: term.id, classId: '', dueDate: '2026-09-30' }),
    ).rejects.toBeInstanceOf(AppError);
  });
});

describe('online payments (recommendations 21 and 22)', () => {
  beforeEach(resetDatabase);

  const setup = async () => {
    const { actor } = await createStaff('bursar');
    const { term, ada } = await createAcademics();
    await fees();
    await issueInvoices(actor, { termId: term.id, classId: '', dueDate: '2026-09-30' });
    const invoice = await db.invoice.findFirstOrThrow({ where: { studentId: ada.id } });
    return { invoice, guardian: await guardianFor(ada.id) };
  };

  it('applies a confirmed payment exactly once, however often it is confirmed', async () => {
    const { invoice, guardian } = await setup();
    const { reference, authorizationUrl } = await startFeePayment(guardian, {
      invoiceId: invoice.id,
    });
    expect(authorizationUrl).toContain('/pay/simulate?reference=');
    // Not paid yet: nothing changes.
    expect(await confirmPayment(reference, 'callback')).toBe('pending');

    simulateCheckout(reference, invoice.totalKobo, true);
    const results = await Promise.all([
      confirmPayment(reference, 'callback'),
      confirmPayment(reference, 'webhook'),
      confirmPayment(reference, 'callback'),
    ]);
    expect(results.every((result) => result === 'success')).toBe(true);
    const paid = await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
    expect(paid.status).toBe('PAID');
    expect(paid.paidKobo).toBe(invoice.totalKobo);
    expect(await db.auditLog.count({ where: { action: 'PAYMENT_RECEIVED' } })).toBe(1);
  });

  it('refuses a payment whose amount does not match what the gateway reports', async () => {
    const { invoice, guardian } = await setup();
    const { reference } = await startFeePayment(guardian, { invoiceId: invoice.id });
    simulateCheckout(reference, 100, true);
    expect(await confirmPayment(reference, 'webhook')).toBe('failed');
    const unpaid = await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
    expect(unpaid.paidKobo).toBe(0);
  });

  it('marks a declined payment as failed without touching the invoice', async () => {
    const { invoice, guardian } = await setup();
    const { reference } = await startFeePayment(guardian, { invoiceId: invoice.id });
    simulateCheckout(reference, invoice.totalKobo, false);
    expect(await confirmPayment(reference, 'callback')).toBe('failed');
    expect((await db.payment.findUniqueOrThrow({ where: { reference } })).status).toBe('FAILED');
  });

  it("will not let a parent pay for someone else's child", async () => {
    const { invoice } = await setup();
    const stranger = await guardianFor(
      (await db.student.findFirstOrThrow({ where: { firstName: 'Chidi' } })).id,
    );
    await expect(startFeePayment(stranger, { invoiceId: invoice.id })).rejects.toThrow(
      /linked to your account/,
    );
  });

  it('takes the application fee once and records it on the application', async () => {
    await db.setting.create({
      data: { key: 'school.operations', value: { applicationFeeNaira: 10000 } },
    });
    const application = await db.application.create({
      data: {
        reference: 'NHC-27-00001',
        entryLevel: 'JSS1',
        sessionLabel: '2027/2028',
        firstName: 'Ife',
        lastName: 'Ola',
        gender: 'FEMALE',
        dateOfBirth: new Date('2015-03-01'),
        previousSchool: 'Sunrise',
        guardianName: 'Mrs Ola',
        guardianRelationship: 'Mother',
        guardianPhone: '08031234567',
        guardianEmail: 'ola@example.com',
        address: 'Ikeja',
      },
    });
    const { reference } = await startApplicantPayment(application.id, 'APPLICATION_FEE');
    simulateCheckout(reference, 10000_00, true);
    expect(await confirmPayment(reference, 'callback')).toBe('success');
    expect(
      (await db.application.findUniqueOrThrow({ where: { id: application.id } }))
        .applicationFeePaidAt,
    ).not.toBeNull();
    await expect(startApplicantPayment(application.id, 'APPLICATION_FEE')).rejects.toBeInstanceOf(
      ConflictError,
    );
  });
});

describe('assessment booking and documents (recommendations 29 and 30)', () => {
  beforeEach(resetDatabase);

  const application = (reference: string) =>
    db.application.create({
      data: {
        reference,
        entryLevel: 'JSS1',
        sessionLabel: '2027/2028',
        firstName: 'Kemi',
        lastName: reference.slice(-2),
        gender: 'FEMALE',
        dateOfBirth: new Date('2015-03-01'),
        previousSchool: 'Sunrise',
        guardianName: 'Mrs Bello',
        guardianRelationship: 'Mother',
        guardianPhone: '08031234567',
        guardianEmail: `${reference.toLowerCase()}@example.com`,
        address: 'Ikeja',
        status: 'UNDER_REVIEW',
      },
    });

  it('books a session and never overfills it', async () => {
    const slot = await db.assessmentSlot.create({
      data: {
        startsAt: new Date(Date.now() + 7 * 86_400_000),
        location: 'Hall',
        capacity: 1,
        entryLevels: ['JSS1'],
      },
    });
    const first = await application('NHC-27-00011');
    const second = await application('NHC-27-00012');
    const outcomes = await Promise.allSettled([
      bookAssessment(first.id, { slotId: slot.id }),
      bookAssessment(second.id, { slotId: slot.id }),
    ]);
    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1);
    expect(await db.application.count({ where: { slotId: slot.id } })).toBe(1);
    const booked = await db.application.findFirstOrThrow({ where: { slotId: slot.id } });
    expect(booked.status).toBe('EXAM_SCHEDULED');
    expect(booked.examDate?.getTime()).toBe(slot.startsAt.getTime());
  });

  it('accepts real images and PDFs and refuses a disguised file', async () => {
    const app = await application('NHC-27-00021');
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0,
      40, 0, 0, 0, 50,
    ]);
    const form = new FormData();
    form.set('purpose', 'passport_photo');
    form.set('file', new File([png], 'me.png', { type: 'image/png' }));
    const stored = await uploadApplicationDocument(app.id, form);
    const row = await db.storedFile.findUniqueOrThrow({ where: { id: stored.id } });
    expect(row.contentType).toBe('image/png');
    expect([row.width, row.height]).toEqual([40, 50]);

    const fake = new FormData();
    fake.set('purpose', 'birth_certificate');
    fake.set(
      'file',
      new File(['<script>alert(1)</script>'], 'cert.pdf', { type: 'application/pdf' }),
    );
    await expect(uploadApplicationDocument(app.id, fake)).rejects.toBeInstanceOf(ValidationError);

    // A second passport photo replaces the first.
    await uploadApplicationDocument(app.id, form);
    expect(
      await db.storedFile.count({ where: { ownerId: app.id, purpose: 'passport_photo' } }),
    ).toBe(1);
  });
});
