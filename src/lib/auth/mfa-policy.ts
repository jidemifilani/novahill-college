import 'server-only';

import { mfaEnforced, serverEnv } from '../env';

/** Senior roles (level at or below MFA_REQUIRED_LEVEL) must use two-factor sign-in when enforced. */
export const isMfaRequired = (level: number): boolean =>
  mfaEnforced && level <= serverEnv.MFA_REQUIRED_LEVEL;
