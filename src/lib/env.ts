import 'server-only';

import { parseServerEnv, type ServerEnv } from './env-schema';

/**
 * Server-side environment contract (CLAUDE.md section 6: Zod server-env
 * validation at boot; the app fails fast on invalid config).
 *
 * src/instrumentation.ts validates the same schema when the server starts, so
 * a misconfigured deployment refuses to start instead of failing on the first
 * request. `server-only` makes the build fail if a client component imports this.
 */

export type { ServerEnv };

export const serverEnv: ServerEnv = parseServerEnv();

export const isProduction = serverEnv.NODE_ENV === 'production';
export const isTest = serverEnv.NODE_ENV === 'test';

/** Whether senior staff must use two-factor sign-in (see MFA_ENFORCEMENT). */
export const mfaEnforced =
  serverEnv.MFA_ENFORCEMENT !== undefined ? serverEnv.MFA_ENFORCEMENT === 'required' : isProduction;
