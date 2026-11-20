import 'server-only';

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Opaque-token helpers. Session cookies carry high-entropy random tokens and
 * only their SHA-256 hash is persisted, so a database dump cannot be replayed.
 */

/** CSPRNG entropy, URL-safe. 32 bytes = 256 bits. */
export const generateToken = (bytes = 32): string => randomBytes(bytes).toString('base64url');

export const hashToken = (token: string): string =>
  createHash('sha256').update(token, 'utf8').digest('hex');

/** Constant-time comparison that does not leak length through timing. */
export const safeEqual = (a: string, b: string): boolean => {
  const bufferA = createHash('sha256').update(a, 'utf8').digest();
  const bufferB = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(bufferA, bufferB);
};
