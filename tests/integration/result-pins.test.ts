import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ForbiddenError,
  PreconditionFailedError,
  RateLimitError,
  ValidationError,
} from '@/lib/api/errors';
import type { CurrentGuardian } from '@/lib/auth/current-user';
import { db } from '@/lib/db';
import { issueInvoices, recordManualPayment } from '@/server/billing-service';
import { simulateCheckout } from '@/server/payments/gateway';
import {
  confirmPayment,
  getPaymentForCallback,
  startFeePayment,
  startParentResultPinPurchase,
  startResultPinPurchase,
} from '@/server/payment-service';
import {
  feesPaidPinFor,
  issueFeesPaidPins,
  issueResultPin,
  openResultPass,
  redeemResultPin,
  resultAccessFor,
  revealPin,
  revokeResultPin,
  updateResultPinSettings,
} from '@/server/result-pin-service';

import { createAcademics, createStaff, resetDatabase } from './helpers';

const sent: { to: string; text: string }[] = [];
vi.mock('@/lib/mailer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mailer')>()),
  sendMailOrThrow: async (message: { to: string; text?: string; html?: string }) => {
    sent.push({ to: message.to, text: `${message.text ?? ''}${message.html ?? ''}` });
    return 'smtp' as const;
  },
}));

const client = (ip = '203.0.113.7') => ({ ipAddress: ip, userAgent: 'vitest', requestId: 'req-1' });

/** Ada has a published First Term result; Chidi's class is not published. */
const setup = async () => {
  const fx = await createAcademics();
  for (const student of [fx.ada, fx.chidi]) {
    await db.scoreEntry.create({
      data: {
        studentId: student.id,
        subjectId: fx.maths.id,
        termId: fx.term.id,
        classId: student.classId as string,
        ca1: 15,
        ca2: 14,
        exam: 50,
        total: 79,
        grade: 'A1',
      },
    });
  }
  await db.resultPublication.create({ data: { classId: fx.jssGold.id, termId: fx.term.id } });
  const { actor } = await createStaff('exams_officer');
  await updateResultPinSettings(actor, { required: true, priceNaira: 1500, maxUses: 2 });
  return { ...fx, actor };
};

const buy = async (fx: Awaited<ReturnType<typeof setup>>, ip?: string) => {
  const { reference } = await startResultPinPurchase(
    {
      admissionNumber: fx.ada.admissionNumber.toLowerCase(),
      lastName: ' test ',
      termId: fx.term.id,
      payerName: 'Pat Parent',
      payerEmail: 'pat@example.com',
    },
    client(ip),
  );
  simulateCheckout(reference, 1500_00, true);
  expect(await confirmPayment(reference, 'callback')).toBe('success');
  const payment = await getPaymentForCallback(reference);
  const pin = revealPin(payment?.resultPin?.pinSealed ?? '');
  expect(pin).toMatch(/^\d{4}-\d{4}-\d{4}$/);
  return { reference, pin: pin as string, payment };
};

describe('result PINs', () => {
  beforeEach(async () => {
    sent.length = 0;
    await resetDatabase();
  });

  it('sells a PIN at the price the school set, makes it on payment and emails it', async () => {
    const fx = await setup();
    expect((await resultAccessFor(fx.ada.id, fx.term.id)).open).toBe(false);

    const { reference, pin, payment } = await buy(fx);
    const stored = await db.payment.findUniqueOrThrow({ where: { reference } });
    expect(stored).toMatchObject({
      purpose: 'RESULT_PIN',
      amountKobo: 1500_00,
      studentId: fx.ada.id,
      termId: fx.term.id,
    });
    expect(payment?.resultPin).toMatchObject({ maxUses: 2, useCount: 0 });

    const row = await db.resultPin.findFirstOrThrow({ where: { paymentId: stored.id } });
    // Neither the hash nor the sealed copy contains the PIN itself.
    expect(row.pinHash).not.toContain(pin.replaceAll('-', ''));
    expect(row.pinSealed).not.toContain(pin.replaceAll('-', ''));
    expect(row.serial).toMatch(/^RPN-2627-\d{6}$/);
    expect(sent.some((mail) => mail.to === 'pat@example.com' && mail.text.includes(pin))).toBe(
      true,
    );
    // A PIN opens the term in the portals; the audit trail never holds the PIN.
    expect((await resultAccessFor(fx.ada.id, fx.term.id)).open).toBe(true);
    const audit = await db.auditLog.findMany({ select: { after: true } });
    expect(JSON.stringify(audit)).not.toContain(pin.replaceAll('-', ''));

    // Confirming twice (callback and webhook) never makes a second PIN.
    expect(await confirmPayment(reference, 'webhook')).toBe('success');
    expect(await db.resultPin.count()).toBe(1);
  });

  it('refuses to sell a PIN for a wrong surname or a result that is not out', async () => {
    const fx = await setup();
    const base = {
      termId: fx.term.id,
      payerName: 'Pat Parent',
      payerEmail: 'pat@example.com',
    };
    await expect(
      startResultPinPurchase(
        { ...base, admissionNumber: fx.ada.admissionNumber, lastName: 'Wrong' },
        client(),
      ),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      startResultPinPurchase(
        { ...base, admissionNumber: fx.chidi.admissionNumber, lastName: 'Test' },
        client(),
      ),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(await db.payment.count()).toBe(0);
  });

  it('opens the result with the PIN, counts each use and stops at the limit', async () => {
    const fx = await setup();
    const { pin } = await buy(fx);
    const input = { admissionNumber: fx.ada.admissionNumber, termId: fx.term.id, pin };

    const first = await redeemResultPin({ ...input, pin: pin.replaceAll('-', ' ') }, client());
    expect(first.usesLeft).toBe(1);
    const pass = await openResultPass(first.pass);
    expect(pass).toMatchObject({ studentId: fx.ada.id, termId: fx.term.id, useCount: 1 });

    expect((await redeemResultPin(input, client())).usesLeft).toBe(0);
    await expect(redeemResultPin(input, client())).rejects.toBeInstanceOf(PreconditionFailedError);
    const row = await db.resultPin.findFirstOrThrow();
    expect(row.useCount).toBe(2);
    expect(await db.auditLog.count({ where: { action: 'PIN_USED' } })).toBe(2);

    // The PIN only fits the student and term it was made for.
    await expect(
      redeemResultPin(
        { ...input, admissionNumber: fx.bola.admissionNumber },
        client('203.0.113.8'),
      ),
    ).rejects.toBeInstanceOf(ValidationError);
    // A tampered or expired pass opens nothing.
    expect(await openResultPass(`${first.pass}x`)).toBeNull();
    expect(await openResultPass(undefined)).toBeNull();
  });

  it('does not use up a PIN while the result is withdrawn for correction', async () => {
    const fx = await setup();
    const { pin } = await buy(fx);
    await db.resultPublication.deleteMany();
    await expect(
      redeemResultPin(
        { admissionNumber: fx.ada.admissionNumber, termId: fx.term.id, pin },
        client(),
      ),
    ).rejects.toBeInstanceOf(PreconditionFailedError);
    expect((await db.resultPin.findFirstOrThrow()).useCount).toBe(0);
  });

  it('limits guessing by address', async () => {
    const fx = await setup();
    const guess = {
      admissionNumber: fx.ada.admissionNumber,
      termId: fx.term.id,
      pin: '0000-0000-0000',
    };
    for (let attempt = 0; attempt < 12; attempt += 1) {
      await expect(redeemResultPin(guess, client('198.51.100.9'))).rejects.toBeInstanceOf(
        ValidationError,
      );
    }
    await expect(redeemResultPin(guess, client('198.51.100.9'))).rejects.toBeInstanceOf(
      RateLimitError,
    );
  });

  it('lets staff issue a PIN for cash and cancel one; teachers cannot', async () => {
    const fx = await setup();
    const issued = await issueResultPin(fx.actor, {
      admissionNumber: fx.ada.admissionNumber,
      termId: fx.term.id,
      note: 'Cash, bursary slip 0042',
    });
    expect(issued.pin).toMatch(/^\d{4}-\d{4}-\d{4}$/);
    expect((await resultAccessFor(fx.ada.id, fx.term.id)).open).toBe(true);

    await revokeResultPin(fx.actor, issued.id, { reason: 'Given to the wrong family' });
    expect((await resultAccessFor(fx.ada.id, fx.term.id)).open).toBe(false);
    await expect(
      redeemResultPin(
        { admissionNumber: fx.ada.admissionNumber, termId: fx.term.id, pin: issued.pin },
        client(),
      ),
    ).rejects.toBeInstanceOf(PreconditionFailedError);
    expect(
      await db.auditLog.count({ where: { action: { in: ['PIN_ISSUED', 'PIN_REVOKED'] } } }),
    ).toBe(2);

    const { actor: teacher } = await createStaff('teacher');
    await expect(
      issueResultPin(teacher, { admissionNumber: fx.ada.admissionNumber, termId: fx.term.id }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      updateResultPinSettings(teacher, { required: false, priceNaira: 0, maxUses: 1 }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('lets a parent buy only for their own child', async () => {
    const fx = await setup();
    const guardian = await db.guardian.create({
      data: { email: 'mum@example.com', firstName: 'Mum', lastName: 'Test', status: 'ACTIVE' },
    });
    const parent: CurrentGuardian = {
      id: guardian.id,
      email: guardian.email,
      firstName: 'Mum',
      lastName: 'Test',
      fullName: 'Mum Test',
      phone: null,
      preferredChannel: 'EMAIL',
      sessionId: 'test',
      childIds: [fx.ada.id],
    };
    const { reference } = await startParentResultPinPurchase(parent, {
      studentId: fx.ada.id,
      termId: fx.term.id,
    });
    expect((await db.payment.findUniqueOrThrow({ where: { reference } })).payerEmail).toBe(
      'mum@example.com',
    );
    await expect(
      startParentResultPinPurchase(parent, { studentId: fx.bola.id, termId: fx.term.id }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('keeps portals open when the school does not require PINs', async () => {
    const fx = await setup();
    await updateResultPinSettings(fx.actor, { required: false, priceNaira: 1500, maxUses: 2 });
    expect((await resultAccessFor(fx.ada.id, fx.term.id)).open).toBe(true);
  });
});

describe('free result PINs for school fees paid in full', () => {
  beforeEach(async () => {
    sent.length = 0;
    await resetDatabase();
  });

  const feesSetup = async (freeWithFullFees: boolean) => {
    const fx = await setup();
    await updateResultPinSettings(fx.actor, {
      required: true,
      priceNaira: 1500,
      maxUses: 3,
      freeWithFullFees,
    });
    const { actor: bursar } = await createStaff('bursar');
    await db.feeItem.create({
      data: {
        label: 'Tuition',
        group: 'ALL',
        amountKobo: 40_000_00,
        frequency: 'PER_TERM',
        sortOrder: 1,
      },
    });
    await issueInvoices(bursar, { termId: fx.term.id, classId: '', dueDate: '2026-09-30' });
    const invoice = await db.invoice.findFirstOrThrow({ where: { studentId: fx.ada.id } });
    await db.student.update({
      where: { id: fx.ada.id },
      data: { guardianEmail: 'ada.home@example.com' },
    });
    const pay = (amountNaira: number) =>
      recordManualPayment(bursar, {
        invoiceId: invoice.id,
        amountNaira,
        method: 'CASH',
        providerReference: '',
        paidOn: '2026-09-20',
        note: '',
      });
    return { ...fx, bursar, invoice, pay };
  };

  it('gives the PIN the moment the invoice is paid in full, and emails it', async () => {
    const fx = await feesSetup(true);
    await fx.pay(25_000);
    expect(await db.resultPin.count()).toBe(0);
    expect((await resultAccessFor(fx.ada.id, fx.term.id)).open).toBe(false);

    await fx.pay(15_000);
    const pin = await db.resultPin.findFirstOrThrow();
    expect(pin).toMatchObject({ source: 'FEES_PAID', studentId: fx.ada.id, maxUses: 3 });
    expect((await resultAccessFor(fx.ada.id, fx.term.id)).open).toBe(true);
    const shown = await feesPaidPinFor(fx.ada.id, fx.term.id);
    expect(shown?.value).toMatch(/^\d{4}-\d{4}-\d{4}$/);
    expect(
      sent.some(
        (mail) => mail.to === 'ada.home@example.com' && mail.text.includes(shown?.value ?? '-'),
      ),
    ).toBe(true);

    // It works on the public checker like a bought PIN.
    const opened = await redeemResultPin(
      { admissionNumber: fx.ada.admissionNumber, termId: fx.term.id, pin: shown?.value ?? '' },
      client(),
    );
    expect(opened.usesLeft).toBe(2);
  });

  it('gives a free PIN for an online fee payment too', async () => {
    const fx = await feesSetup(true);
    const guardian = await db.guardian.create({
      data: { email: 'dad@example.com', firstName: 'Dad', lastName: 'Test', status: 'ACTIVE' },
    });
    const { reference } = await startFeePayment(
      {
        id: guardian.id,
        email: guardian.email,
        firstName: 'Dad',
        lastName: 'Test',
        fullName: 'Dad Test',
        phone: null,
        preferredChannel: 'EMAIL',
        sessionId: 'test',
        childIds: [fx.ada.id],
      },
      { invoiceId: fx.invoice.id },
    );
    simulateCheckout(reference, fx.invoice.totalKobo, true);
    expect(await confirmPayment(reference, 'callback')).toBe('success');
    expect(await db.resultPin.count({ where: { source: 'FEES_PAID' } })).toBe(1);
    expect(
      sent.some((mail) => mail.to === 'dad@example.com' && /Result PIN: \d{4}-/.test(mail.text)),
    ).toBe(true);
  });

  it('gives nothing while the option is off, and catches up when it is switched on', async () => {
    const fx = await feesSetup(false);
    await fx.pay(40_000);
    expect(await db.resultPin.count()).toBe(0);
    await expect(issueFeesPaidPins(fx.actor, { termId: fx.term.id })).rejects.toBeInstanceOf(
      PreconditionFailedError,
    );

    await updateResultPinSettings(fx.actor, {
      required: true,
      priceNaira: 1500,
      maxUses: 3,
      freeWithFullFees: true,
    });
    // The portal opens straight away; the catch-up sends the PIN for the checker.
    expect((await resultAccessFor(fx.ada.id, fx.term.id)).open).toBe(true);
    expect((await issueFeesPaidPins(fx.actor, { termId: fx.term.id })).issued).toBe(1);
    expect((await issueFeesPaidPins(fx.actor, { termId: fx.term.id })).issued).toBe(0);
    expect(await db.resultPin.count({ where: { source: 'FEES_PAID' } })).toBe(1);
  });
});
