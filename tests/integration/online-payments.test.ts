import { createHmac } from 'node:crypto';

import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ForbiddenError, PreconditionFailedError, ValidationError } from '@/lib/api/errors';
import type { CurrentGuardian } from '@/lib/auth/current-user';
import { db } from '@/lib/db';
import { issueInvoices } from '@/server/billing-service';
import { checkoutOptions, confirmPayment, startFeePayment } from '@/server/payment-service';
import { getPaymentSettingsView, savePaymentSettings } from '@/server/payments/settings';
import { testProviderConnection } from '@/server/payments/test-connection';
import { POST as flutterwaveWebhook } from '@/app/api/webhooks/flutterwave/route';
import { POST as paystackWebhook } from '@/app/api/webhooks/paystack/route';

import { createAcademics, createStaff, PASSWORD, resetDatabase } from './helpers';

vi.mock('@/lib/mailer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mailer')>()),
  sendMail: async () => undefined,
}));

const PAYSTACK_SECRET = 'sk_test_0123456789abcdef0123456789abcdef01234567';
const FLUTTERWAVE_SECRET = 'FLWSECK_TEST-0123456789abcdef0123456789abcdef-X';
const FLUTTERWAVE_HASH = 'a-long-random-webhook-phrase';

const settings = (overrides: Record<string, unknown> = {}) => ({
  paystack: { enabled: false, publicKey: '', secretKey: '', removeKeys: false },
  flutterwave: { enabled: false, publicKey: '', secretKey: '', secretHash: '', removeKeys: false },
  currentPassword: PASSWORD,
  ...overrides,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const guardianFor = async (studentId: string): Promise<CurrentGuardian> => {
  const guardian = await db.guardian.create({
    data: { email: 'pay@example.com', firstName: 'Pat', lastName: 'Parent', status: 'ACTIVE' },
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

const invoiceSetup = async () => {
  const { actor } = await createStaff('bursar');
  const { term, ada } = await createAcademics();
  await db.feeItem.create({
    data: {
      label: 'Tuition',
      group: 'ALL',
      amountKobo: 50_000_00,
      frequency: 'PER_TERM',
      sortOrder: 1,
    },
  });
  await issueInvoices(actor, { termId: term.id, classId: '', dueDate: '2026-09-30' });
  const invoice = await db.invoice.findFirstOrThrow({ where: { studentId: ada.id } });
  return { invoice, guardian: await guardianFor(ada.id) };
};

describe('payment settings on the dashboard', () => {
  beforeEach(resetDatabase);

  it('encrypts saved keys, never returns them, and keeps them out of the audit log', async () => {
    const { actor } = await createStaff('super_admin');
    const view = await savePaymentSettings(
      actor,
      settings({
        paystack: { enabled: true, publicKey: '', secretKey: PAYSTACK_SECRET, removeKeys: false },
      }),
    );
    expect(view.paystack).toMatchObject({
      enabled: true,
      secretKeyLast4: '4567',
      mode: 'test',
      source: 'dashboard',
    });
    expect(JSON.stringify(view)).not.toContain(PAYSTACK_SECRET);

    const stored = await db.setting.findUniqueOrThrow({ where: { key: 'payments.config' } });
    expect(JSON.stringify(stored.value)).not.toContain(PAYSTACK_SECRET);
    const audit = await db.auditLog.findFirstOrThrow({ where: { entityType: 'PaymentSettings' } });
    expect(JSON.stringify(audit)).not.toContain(PAYSTACK_SECRET);
    expect(JSON.stringify(audit.after)).toContain('ending 4567');

    // A real provider is on, so the test checkout steps aside.
    expect((await checkoutOptions()).map((option) => option.name)).toEqual(['paystack']);
  });

  it('asks for the password, and only lets the Super Admin change keys', async () => {
    const { actor } = await createStaff('super_admin');
    await expect(
      savePaymentSettings(actor, { ...settings(), currentPassword: 'not-my-password' }),
    ).rejects.toBeInstanceOf(ValidationError);
    const { actor: principal } = await createStaff('principal');
    await expect(savePaymentSettings(principal, settings())).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getPaymentSettingsView(principal)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('will not switch a provider on without its keys, nor Flutterwave without the webhook hash', async () => {
    const { actor } = await createStaff('super_admin');
    const attempt = savePaymentSettings(
      actor,
      settings({
        paystack: { enabled: true, publicKey: '', secretKey: '', removeKeys: false },
        flutterwave: {
          enabled: true,
          publicKey: '',
          secretKey: FLUTTERWAVE_SECRET,
          secretHash: '',
          removeKeys: false,
        },
      }),
    );
    const error = await attempt.catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ValidationError);
    const paths = ((error as ValidationError).fieldErrors ?? []).map((item) => item.path);
    expect(paths).toEqual(expect.arrayContaining(['paystack.secretKey', 'flutterwave.secretHash']));
  });

  it('keeps a saved secret when the field is left blank, and removes it on request', async () => {
    const { actor } = await createStaff('super_admin');
    await savePaymentSettings(
      actor,
      settings({
        paystack: {
          enabled: true,
          publicKey: 'pk_test_abcdef0123456789',
          secretKey: PAYSTACK_SECRET,
          removeKeys: false,
        },
      }),
    );
    const kept = await savePaymentSettings(
      actor,
      settings({
        paystack: {
          enabled: false,
          publicKey: 'pk_test_abcdef0123456789',
          secretKey: '',
          removeKeys: false,
        },
      }),
    );
    expect(kept.paystack).toMatchObject({ enabled: false, secretKeyLast4: '4567' });
    const removed = await savePaymentSettings(
      actor,
      settings({ paystack: { enabled: false, publicKey: '', secretKey: '', removeKeys: true } }),
    );
    expect(removed.paystack.secretKeyLast4).toBeNull();
  });
});

describe('paying with Flutterwave', () => {
  beforeEach(async () => {
    await resetDatabase();
    const { actor } = await createStaff('super_admin');
    await savePaymentSettings(
      actor,
      settings({
        flutterwave: {
          enabled: true,
          publicKey: '',
          secretKey: FLUTTERWAVE_SECRET,
          secretHash: FLUTTERWAVE_HASH,
          removeKeys: false,
        },
      }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('starts a hosted checkout and applies the money only after Flutterwave confirms the exact amount', async () => {
    const { invoice, guardian } = await invoiceSetup();
    const calls: { url: string; body: unknown }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
        if (url.endsWith('/v3/payments')) {
          return json({
            status: 'success',
            data: { link: 'https://checkout.flutterwave.com/pay/abc' },
          });
        }
        const reference = new URL(url).searchParams.get('tx_ref');
        return json({
          status: 'success',
          data: {
            id: 991,
            tx_ref: reference,
            status: 'successful',
            amount: invoice.totalKobo / 100,
            currency: 'NGN',
            payment_type: 'card',
            created_at: '2026-11-28T10:00:00Z',
          },
        });
      }),
    );

    const { reference, authorizationUrl } = await startFeePayment(guardian, {
      invoiceId: invoice.id,
      provider: 'flutterwave',
    });
    expect(authorizationUrl).toBe('https://checkout.flutterwave.com/pay/abc');
    expect(calls[0]?.body).toMatchObject({
      tx_ref: reference,
      amount: invoice.totalKobo / 100,
      currency: 'NGN',
    });
    expect((await db.payment.findUniqueOrThrow({ where: { reference } })).provider).toBe(
      'FLUTTERWAVE',
    );

    expect(await confirmPayment(reference, 'callback')).toBe('success');
    const paid = await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
    expect(paid.paidKobo).toBe(invoice.totalKobo);
    expect(calls.some((call) => call.url.includes('verify_by_reference'))).toBe(true);
  });

  it('refuses a payment whose amount does not match, and a provider that is not switched on', async () => {
    const { invoice, guardian } = await invoiceSetup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('/v3/payments')
          ? json({ status: 'success', data: { link: 'https://checkout.flutterwave.com/pay/x' } })
          : json({
              status: 'success',
              data: {
                id: 1,
                tx_ref: new URL(url).searchParams.get('tx_ref'),
                status: 'successful',
                amount: 100,
                currency: 'NGN',
              },
            }),
      ),
    );
    const { reference } = await startFeePayment(guardian, {
      invoiceId: invoice.id,
      provider: 'flutterwave',
    });
    expect(await confirmPayment(reference, 'webhook')).toBe('failed');
    expect((await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).paidKobo).toBe(0);
    await expect(
      startFeePayment(guardian, { invoiceId: invoice.id, provider: 'paystack' }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('accepts webhooks only with the right verif-hash', async () => {
    const { invoice, guardian } = await invoiceSetup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('/v3/payments')
          ? json({ status: 'success', data: { link: 'https://checkout.flutterwave.com/pay/y' } })
          : json({
              status: 'success',
              data: {
                id: 2,
                tx_ref: new URL(url).searchParams.get('tx_ref'),
                status: 'successful',
                amount: invoice.totalKobo / 100,
                currency: 'NGN',
              },
            }),
      ),
    );
    const { reference } = await startFeePayment(guardian, {
      invoiceId: invoice.id,
      provider: 'flutterwave',
    });
    const body = JSON.stringify({
      event: 'charge.completed',
      data: { tx_ref: reference, status: 'successful' },
    });
    const send = (hash: string) =>
      flutterwaveWebhook(
        new NextRequest('http://localhost/api/webhooks/flutterwave', {
          method: 'POST',
          body,
          headers: { 'verif-hash': hash, 'content-type': 'application/json' },
        }),
      );
    expect((await send('wrong-hash')).status).toBe(401);
    expect((await db.payment.findUniqueOrThrow({ where: { reference } })).status).toBe('PENDING');
    expect((await send(FLUTTERWAVE_HASH)).status).toBe(200);
    expect((await db.payment.findUniqueOrThrow({ where: { reference } })).status).toBe('SUCCESS');
  });

  it('tests the saved key with a harmless call', async () => {
    const { actor } = await createStaff('super_admin', { email: 'second-admin@school.test' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ status: 'success', data: { currency: 'NGN' } })),
    );
    expect(await testProviderConnection(actor, { provider: 'flutterwave' })).toMatchObject({
      mode: 'test',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ status: 'error', message: 'Invalid authorization key' }, 401)),
    );
    await expect(testProviderConnection(actor, { provider: 'flutterwave' })).rejects.toBeInstanceOf(
      PreconditionFailedError,
    );
    await expect(testProviderConnection(actor, { provider: 'paystack' })).rejects.toBeInstanceOf(
      PreconditionFailedError,
    );
  });
});

describe('Paystack webhooks signed with the dashboard key', () => {
  beforeEach(resetDatabase);

  it('checks the signature against the key saved on the dashboard', async () => {
    const { actor } = await createStaff('super_admin');
    await savePaymentSettings(
      actor,
      settings({
        paystack: { enabled: true, publicKey: '', secretKey: PAYSTACK_SECRET, removeKeys: false },
      }),
    );
    const body = JSON.stringify({
      event: 'charge.success',
      data: { reference: 'NHC-not-a-real-payment' },
    });
    const send = (signature: string) =>
      paystackWebhook(
        new NextRequest('http://localhost/api/webhooks/paystack', {
          method: 'POST',
          body,
          headers: { 'x-paystack-signature': signature },
        }),
      );
    expect((await send('bad')).status).toBe(401);
    const good = createHmac('sha512', PAYSTACK_SECRET).update(body).digest('hex');
    expect((await send(good)).status).toBe(200);
  });
});
