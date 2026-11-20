import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Time-based one-time passwords (RFC 6238, SHA-1, 6 digits, 30-second steps):
 * the codes every authenticator app (Google Authenticator, Microsoft
 * Authenticator, Authy, 1Password) produces. Pure functions with no
 * server-only import, so the unit tests can check them against the RFC
 * vectors.
 */

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;

export const base32Encode = (bytes: Uint8Array): string => {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32[(value << (5 - bits)) & 31];
  return output;
};

export const base32Decode = (input: string): Buffer => {
  const clean = input.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0;
  let value = 0;
  const output: number[] = [];
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index === -1) throw new Error('Invalid base32 character');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(output);
};

/** 160 random bits, the size RFC 4226 recommends. */
export const generateTotpSecret = (): string => base32Encode(randomBytes(20));

/** HOTP (RFC 4226) for one counter value. */
export const hotp = (secret: Buffer, counter: number, digits = TOTP_DIGITS): string => {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', secret).update(message).digest();
  const offset = (digest[digest.length - 1] ?? 0) & 0x0f;
  const binary =
    (((digest[offset] ?? 0) & 0x7f) << 24) |
    (((digest[offset + 1] ?? 0) & 0xff) << 16) |
    (((digest[offset + 2] ?? 0) & 0xff) << 8) |
    ((digest[offset + 3] ?? 0) & 0xff);
  return String(binary % 10 ** digits).padStart(digits, '0');
};

export const totpStep = (at: Date = new Date()): number =>
  Math.floor(at.getTime() / 1000 / TOTP_STEP_SECONDS);

export const totpAt = (secretBase32: string, at: Date = new Date()): string =>
  hotp(base32Decode(secretBase32), totpStep(at));

/**
 * Checks a code against the current step and one step either side, to allow
 * for phone clocks that drift. Returns the matching step so the caller can
 * refuse to accept the same code twice; codes from `lastUsedStep` or earlier
 * are rejected.
 */
export const verifyTotp = (
  secretBase32: string,
  code: string,
  { at = new Date(), window = 1, lastUsedStep = null as number | null } = {},
): number | null => {
  const clean = code.replace(/\s/g, '');
  if (!/^\d{6}$/.test(clean)) return null;
  const secret = base32Decode(secretBase32);
  const current = totpStep(at);
  let matched: number | null = null;
  // Check every candidate step, so the time taken does not reveal which matched.
  for (let step = current - window; step <= current + window; step += 1) {
    const expected = Buffer.from(hotp(secret, step));
    if (timingSafeEqual(expected, Buffer.from(clean)) && matched === null) matched = step;
  }
  if (matched === null) return null;
  if (lastUsedStep !== null && matched <= lastUsedStep) return null;
  return matched;
};

/** The URI authenticator apps read from the QR code. */
export const otpauthUri = (secretBase32: string, account: string, issuer: string): string => {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
};
