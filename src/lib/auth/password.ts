import 'server-only';

import { createHash, randomBytes } from 'node:crypto';

import { compare, hash } from 'bcryptjs';

import { serverEnv } from '../env';

import { checkPasswordPolicy as checkPolicy } from './password-policy';

/**
 * Password hashing with bcrypt (cost >= 12 outside tests, enforced in env.ts).
 *
 * bcrypt truncates input at 72 bytes, so the password is pre-hashed with
 * SHA-256 and bcrypt receives the 44-byte base64 digest. Applied uniformly, so
 * hashing and verification always agree.
 */

const prepare = (password: string): string =>
  createHash('sha256').update(password, 'utf8').digest('base64');

export const hashPassword = async (password: string): Promise<string> =>
  hash(prepare(password), serverEnv.BCRYPT_COST);

export const verifyPassword = async (password: string, passwordHash: string): Promise<boolean> => {
  try {
    return await compare(prepare(password), passwordHash);
  } catch {
    return false;
  }
};

/**
 * A real bcrypt hash of an unguessable value. Comparing against it makes a
 * sign-in for an unknown account cost the same time as one for a real account.
 */
const DECOY_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKcEe.Q0bHFwSuyOcOsSXQcjYTxJ8TGqwhMkC';

export const burnPasswordComparison = async (password: string): Promise<void> => {
  await verifyPassword(password, DECOY_HASH);
};

export const checkPasswordPolicy = (
  password: string,
  personal: readonly (string | undefined)[] = [],
): string[] => checkPolicy(password, serverEnv.PASSWORD_MIN_LENGTH, personal);

/**
 * A readable temporary password for admin resets: three words-ish chunks and
 * digits, e.g. "kite-river-4729". Long enough to pass the policy, easy to read
 * aloud to a student, and always replaced on first sign-in.
 */
const SYLLABLES = [
  'ba',
  'de',
  'fi',
  'go',
  'ku',
  'la',
  'me',
  'no',
  'pa',
  'ri',
  'so',
  'tu',
  'vi',
  'ye',
  'zo',
];

export const generateTemporaryPassword = (): string => {
  const bytes = randomBytes(10);
  const word = (offset: number) =>
    Array.from(
      { length: 3 },
      (_, i) => SYLLABLES[(bytes[offset + i] ?? 0) % SYLLABLES.length],
    ).join('');
  const digits = ((bytes.readUInt16BE(8) % 9000) + 1000).toString();
  return `${word(0)}-${word(3)}-${digits}`;
};
