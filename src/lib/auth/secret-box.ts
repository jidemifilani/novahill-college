import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';

/**
 * Encryption at rest for small secrets (two-factor seeds) and keyed hashing
 * for recovery codes. Keys are derived from AUTH_SECRET with HKDF, one per
 * purpose, so a leaked database alone reveals neither.
 *
 * Rotating AUTH_SECRET makes stored two-factor seeds unreadable: staff then
 * set up their authenticator again (an administrator can reset it).
 *
 * No server-only import: the functions take the secret as an argument, so
 * unit tests can exercise them directly.
 */

const VERSION = 'v1';

const deriveKey = (secret: string, purpose: string): Buffer =>
  Buffer.from(hkdfSync('sha256', secret, 'novahill-secret-box', purpose, 32));

/** AES-256-GCM. Output: v1.<iv>.<tag>.<ciphertext>, each base64url. */
export const sealSecret = (plaintext: string, secret: string, purpose: string): string => {
  const key = deriveKey(secret, purpose);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv, tag, ciphertext]
    .map((part) => (typeof part === 'string' ? part : part.toString('base64url')))
    .join('.');
};

/** Returns null when the value was tampered with or sealed under another key. */
export const openSecret = (sealed: string, secret: string, purpose: string): string | null => {
  const [version, iv, tag, ciphertext] = sealed.split('.');
  if (version !== VERSION || !iv || !tag || !ciphertext) return null;
  try {
    const decipher = createDecipheriv(
      'aes-256-gcm',
      deriveKey(secret, purpose),
      Buffer.from(iv, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    return null;
  }
};

/** HMAC-SHA256 under a derived key: offline guessing needs the server secret too. */
export const keyedHash = (value: string, secret: string, purpose: string): string =>
  createHmac('sha256', deriveKey(secret, purpose)).update(value, 'utf8').digest('hex');

// ── Recovery codes ──────────────────────────────────────────────────────────

/** No 0/O or 1/I/L, so codes survive being read aloud or written down. */
const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const generateRecoveryCodes = (count = 10): string[] =>
  Array.from({ length: count }, () => {
    const bytes = randomBytes(10);
    const chars = [...bytes].map((byte) => RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length]);
    return `${chars.slice(0, 5).join('')}-${chars.slice(5, 10).join('')}`;
  });

export const normaliseRecoveryCode = (code: string): string =>
  code.toUpperCase().replace(/[^A-Z0-9]/g, '');
