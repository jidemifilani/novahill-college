import { describe, expect, it } from 'vitest';

import {
  flutterwaveAmountToKobo,
  keyMode,
  koboToFlutterwaveAmount,
  mapFlutterwaveStatus,
  mapPaystackStatus,
} from '@/lib/payments/providers';
import { paymentSettingsSchema } from '@/lib/validation/payments';

describe('payment provider rules', () => {
  it('reads test or live from the key itself', () => {
    expect(keyMode('sk_test_abc')).toBe('test');
    expect(keyMode('pk_live_abc')).toBe('live');
    expect(keyMode('FLWSECK_TEST-abc-X')).toBe('test');
    expect(keyMode('FLWPUBK-abc-X')).toBe('live');
    expect(keyMode('something-else')).toBeNull();
  });

  it('converts between kobo and Flutterwave naira without drift', () => {
    expect(koboToFlutterwaveAmount(45_000_00)).toBe(45000);
    expect(koboToFlutterwaveAmount(1234_56)).toBe(1234.56);
    expect(flutterwaveAmountToKobo(1234.56)).toBe(1234_56);
    expect(flutterwaveAmountToKobo('1000')).toBe(0);
  });

  it('maps provider statuses to ours', () => {
    expect(mapFlutterwaveStatus('successful')).toBe('success');
    expect(mapFlutterwaveStatus('cancelled')).toBe('failed');
    expect(mapFlutterwaveStatus('pending')).toBe('pending');
    expect(mapPaystackStatus('abandoned')).toBe('failed');
    expect(mapPaystackStatus('ongoing')).toBe('pending');
  });
});

describe('payment settings validation', () => {
  const base = {
    paystack: { enabled: false, publicKey: '', secretKey: '' },
    flutterwave: { enabled: false, publicKey: '', secretKey: '', secretHash: '' },
    currentPassword: 'x',
  };

  it('rejects keys in the wrong place or of mixed modes', () => {
    expect(
      paymentSettingsSchema.safeParse({
        ...base,
        paystack: { enabled: true, publicKey: '', secretKey: 'pk_test_0123456789ab' },
      }).success,
    ).toBe(false);
    expect(
      paymentSettingsSchema.safeParse({
        ...base,
        paystack: {
          enabled: true,
          publicKey: 'pk_live_0123456789ab',
          secretKey: 'sk_test_0123456789ab',
        },
      }).success,
    ).toBe(false);
    expect(
      paymentSettingsSchema.safeParse({
        ...base,
        flutterwave: {
          enabled: true,
          publicKey: '',
          secretKey: 'FLWSECK_TEST-0123456789ab-X',
          secretHash: 'short',
        },
      }).success,
    ).toBe(false);
    expect(paymentSettingsSchema.safeParse({ ...base, currentPassword: '' }).success).toBe(false);
  });

  it('accepts well-formed keys', () => {
    const parsed = paymentSettingsSchema.parse({
      ...base,
      paystack: {
        enabled: true,
        publicKey: 'pk_test_0123456789ab',
        secretKey: 'sk_test_0123456789ab',
      },
      flutterwave: {
        enabled: true,
        publicKey: 'FLWPUBK_TEST-0123456789ab-X',
        secretKey: 'FLWSECK_TEST-0123456789ab-X',
        secretHash: 'a-long-random-phrase',
      },
    });
    expect(parsed.paystack.removeKeys).toBe(false);
  });
});
