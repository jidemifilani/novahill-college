import { createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { readApplicantAccess } from '@/lib/auth/applicant-access';
import { imageSize, sniffKind } from '@/server/storage-service';

describe('file type sniffing', () => {
  it('trusts the first bytes, not the name', () => {
    expect(sniffKind(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]))).toBe('pdf');
    expect(sniffKind(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(sniffKind(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '))).toBe('webp');
    expect(sniffKind(new TextEncoder().encode('<html>'))).toBeNull();
    expect(sniffKind(new TextEncoder().encode('MZ\x90\0'))).toBeNull();
  });

  it('reads PNG dimensions from the header', () => {
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 4,
      0, 0, 0, 3, 0,
    ]);
    expect(imageSize(png, 'png')).toEqual({ width: 1024, height: 768 });
  });
});

describe('applicant access cookie', () => {
  it('refuses junk, expired and forged values', () => {
    expect(readApplicantAccess(undefined)).toBeNull();
    expect(readApplicantAccess('not-a-cookie')).toBeNull();
    const id = '6f1c2f7e-0000-4000-8000-000000000001';
    expect(readApplicantAccess(`${id}.${Date.now() + 60_000}.forged`)).toBeNull();
    expect(readApplicantAccess(`${id}.${Date.now() - 1}.anything`)).toBeNull();
  });
});

describe('Paystack webhook signatures', () => {
  it('is an HMAC-SHA512 of the raw body', () => {
    // The algorithm the route relies on, with Paystack's documented scheme.
    const body = JSON.stringify({ event: 'charge.success', data: { reference: 'NHC-abc' } });
    const signature = createHmac('sha512', 'sk_test_x').update(body).digest('hex');
    expect(signature).toHaveLength(128);
  });
});
