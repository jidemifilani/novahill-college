import { describe, expect, it } from 'vitest';

import { checkPasswordPolicy } from '@/lib/auth/password-policy';
import { issueResetToken, verifyResetToken } from '@/lib/auth/reset-token';
import { safeEqual } from '@/lib/auth/tokens';
import { toCsv } from '@/lib/csv';
import { safeNext } from '@/lib/safe-next';

describe('post-login redirects', () => {
  it('keeps relative paths inside the expected area', () => {
    expect(safeNext('/admin/students?q=ade', '/admin')).toBe('/admin/students?q=ade');
    expect(safeNext('/portal/results/x', '/portal')).toBe('/portal/results/x');
  });

  it.each([
    ['https://evil.example/admin'],
    ['//evil.example/admin'],
    ['/\\evil.example'],
    ['/portal'],
    ['javascript:alert(1)'],
    [undefined],
  ])('rejects %s for the staff area', (value) => {
    expect(safeNext(value, '/admin')).toBe('/admin');
  });
});

describe('password reset JWTs (jose)', () => {
  it('round-trips the user id and a unique jti', async () => {
    const issued = await issueResetToken('6f1c2c68-3f5a-4e47-9a43-3c1d2b0b6a11');
    const verified = await verifyResetToken(issued.token);
    expect(verified).toEqual({ userId: '6f1c2c68-3f5a-4e47-9a43-3c1d2b0b6a11', jti: issued.jti });
  });

  it('expires within 30 minutes', async () => {
    const issued = await issueResetToken('6f1c2c68-3f5a-4e47-9a43-3c1d2b0b6a11');
    expect(issued.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(30 * 60 * 1000);
  });

  it('rejects a tampered token', async () => {
    const issued = await issueResetToken('6f1c2c68-3f5a-4e47-9a43-3c1d2b0b6a11');
    const [header, payload, signature] = issued.token.split('.');
    const forged = `${header}.${payload}.${signature?.slice(0, -2)}AA`;
    expect(await verifyResetToken(forged)).toBeNull();
  });

  it('rejects garbage without throwing', async () => {
    expect(await verifyResetToken('not-a-token-at-all-but-long-enough')).toBeNull();
  });
});

describe('constant-time comparison', () => {
  it('compares equal and unequal strings of any length', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });
});

describe('CSV export', () => {
  it('neutralises spreadsheet formulas typed into public forms', () => {
    const csv = toCsv(['Name'], [['=HYPERLINK("http://evil")'], ['+2348031234567'], ['@SUM(A1)']]);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(csv).toContain(`'+2348031234567`);
    expect(csv).toContain(`'@SUM(A1)`);
  });

  it('starts with a BOM so Excel reads Yoruba names and ₦ correctly', () => {
    expect(toCsv(['Name'], [['Ṣọlá']]).charCodeAt(0)).toBe(0xfeff);
  });
});

describe('password policy', () => {
  it('accepts a reasonable passphrase', () => {
    expect(checkPasswordPolicy('kola-nut-sunrise-42', 10)).toEqual([]);
  });

  it('rejects short, common or personal passwords', () => {
    expect(checkPasswordPolicy('abc123', 10)).toContain('At least 10 characters');
    expect(checkPasswordPolicy('password123', 10)).toContain('Not a commonly used password');
    expect(checkPasswordPolicy('adeyemi2026!', 10, ['k.adeyemi@novahill.example'])).toContain(
      'Does not contain your name or ID',
    );
  });
});
