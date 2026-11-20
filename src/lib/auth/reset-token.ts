import 'server-only';

import { randomUUID } from 'node:crypto';

import { jwtVerify, SignJWT, errors as joseErrors } from 'jose';

import { serverEnv } from '../env';

/**
 * Password-reset tokens (CLAUDE.md section 6: jose JWTs for password reset
 * only, expiry of 30 minutes or less).
 *
 * The JWT is signed with HS256 and carries the user id (`sub`) and a unique id
 * (`jti`). The `jti` is also stored in `password_reset_tokens`, which makes a
 * link single-use and lets a newer request void every older link. A signature
 * alone could not do either.
 */

const ISSUER = 'novahill-college';
const AUDIENCE = 'password-reset';

const key = (): Uint8Array => new TextEncoder().encode(`${serverEnv.AUTH_SECRET}:password-reset`);

export type IssuedResetToken = { token: string; jti: string; expiresAt: Date };

export const issueResetToken = async (userId: string): Promise<IssuedResetToken> => {
  const jti = randomUUID();
  const ttlSeconds = serverEnv.RESET_TOKEN_TTL_MINUTES * 60;
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(userId)
    .setJti(jti)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(key());

  return { token, jti, expiresAt };
};

export type VerifiedResetToken = { userId: string; jti: string };

/** Returns null for a token that is malformed, tampered with or expired. */
export const verifyResetToken = async (token: string): Promise<VerifiedResetToken | null> => {
  if (token.length < 20 || token.length > 2000) return null;
  try {
    const { payload } = await jwtVerify(token, key(), {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ['HS256'],
    });
    if (typeof payload.sub !== 'string' || typeof payload.jti !== 'string') return null;
    return { userId: payload.sub, jti: payload.jti };
  } catch (error) {
    if (error instanceof joseErrors.JOSEError) return null;
    throw error;
  }
};
