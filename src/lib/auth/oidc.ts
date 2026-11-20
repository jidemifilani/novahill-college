import 'server-only';

import { createHash, timingSafeEqual } from 'node:crypto';

import { createRemoteJWKSet, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose';

import { serverEnv } from '../env';

import { openSecret, sealSecret } from './secret-box';
import { generateToken } from './tokens';

/**
 * OpenID Connect sign-in for staff with Microsoft Entra ID or Google
 * Workspace (recommendation 60). Authorization code flow with PKCE, a state
 * value and a nonce, all kept in a sealed, 10-minute, HttpOnly cookie.
 *
 * SSO proves an email address and nothing more: it never creates accounts or
 * grants roles. The address must belong to an existing, active staff member.
 */

export type SsoProvider = 'microsoft' | 'google';

export type ProviderConfig = {
  id: SsoProvider;
  label: string;
  authorizeUrl: string;
  tokenUrl: string;
  jwksUrl: string;
  clientId: string;
  clientSecret: string;
  /** Tenant ID when pinned to one Entra tenant; null for multi-tenant. */
  tenantId: string | null;
};

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const providerConfig = (provider: string): ProviderConfig | null => {
  if (provider === 'microsoft' && serverEnv.AUTH_ENTRA_ENABLED) {
    const tenant = serverEnv.ENTRA_TENANT_ID || 'organizations';
    return {
      id: 'microsoft',
      label: 'Microsoft',
      authorizeUrl: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`,
      tokenUrl: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
      jwksUrl: `https://login.microsoftonline.com/${tenant}/discovery/v2.0/keys`,
      clientId: serverEnv.ENTRA_CLIENT_ID ?? '',
      clientSecret: serverEnv.ENTRA_CLIENT_SECRET ?? '',
      tenantId: GUID.test(tenant) ? tenant.toLowerCase() : null,
    };
  }
  if (provider === 'google' && serverEnv.AUTH_GOOGLE_ENABLED) {
    return {
      id: 'google',
      label: 'Google',
      authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      jwksUrl: 'https://www.googleapis.com/oauth2/v3/certs',
      clientId: serverEnv.GOOGLE_CLIENT_ID ?? '',
      clientSecret: serverEnv.GOOGLE_CLIENT_SECRET ?? '',
      tenantId: null,
    };
  }
  return null;
};

export const enabledProviders = (): { id: SsoProvider; label: string }[] =>
  (['microsoft', 'google'] as const)
    .map((id) => providerConfig(id))
    .filter((config): config is ProviderConfig => config !== null)
    .map(({ id, label }) => ({ id, label }));

export const redirectUriFor = (provider: SsoProvider) =>
  `${serverEnv.APP_URL.replace(/\/$/, '')}/api/auth/staff/sso/${provider}/callback`;

// ── State cookie ────────────────────────────────────────────────────────────

export const SSO_STATE_COOKIE = 'nhc_sso_state';
const STATE_TTL_MS = 10 * 60 * 1000;
const STATE_PURPOSE = 'staff-sso-state';

type SsoState = { p: SsoProvider; s: string; n: string; v: string; next: string; exp: number };

const pkceChallenge = (verifier: string) =>
  createHash('sha256').update(verifier).digest('base64url');

export const createAuthorizationRequest = (config: ProviderConfig, nextPath: string) => {
  const state: SsoState = {
    p: config.id,
    s: generateToken(24),
    n: generateToken(24),
    v: generateToken(48),
    next: nextPath,
    exp: Date.now() + STATE_TTL_MS,
  };
  const params = new URLSearchParams({
    client_id: config.clientId,
    response_type: 'code',
    redirect_uri: redirectUriFor(config.id),
    scope: 'openid email profile',
    state: state.s,
    nonce: state.n,
    code_challenge: pkceChallenge(state.v),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  return {
    url: `${config.authorizeUrl}?${params.toString()}`,
    cookie: sealSecret(JSON.stringify(state), serverEnv.AUTH_SECRET, STATE_PURPOSE),
    expiresAt: new Date(state.exp),
  };
};

export class SsoError extends Error {
  constructor(
    readonly reason: 'expired' | 'cancelled' | 'failed' | 'no-account' | 'domain' | 'suspended',
    message: string,
  ) {
    super(message);
    this.name = 'SsoError';
  }
}

/** Opens the cookie and checks it belongs to this provider and this redirect. */
export const readAuthorizationState = (
  cookie: string | undefined,
  provider: SsoProvider,
  returnedState: string | null,
): SsoState => {
  const opened = cookie ? openSecret(cookie, serverEnv.AUTH_SECRET, STATE_PURPOSE) : null;
  if (!opened) throw new SsoError('expired', 'No sign-in was in progress in this browser.');
  const state = JSON.parse(opened) as SsoState;
  if (state.exp < Date.now()) throw new SsoError('expired', 'The sign-in took too long.');
  const given = Buffer.from(returnedState ?? '');
  const expected = Buffer.from(state.s);
  if (
    state.p !== provider ||
    given.length !== expected.length ||
    !timingSafeEqual(given, expected)
  ) {
    throw new SsoError('failed', 'The sign-in response did not match this browser.');
  }
  return state;
};

// ── Code exchange and ID token ──────────────────────────────────────────────

export const exchangeCode = async (
  config: ProviderConfig,
  code: string,
  verifier: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> => {
  const response = await fetchImpl(config.tokenUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUriFor(config.id),
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await response.json().catch(() => ({}))) as { id_token?: unknown };
  if (!response.ok || typeof body.id_token !== 'string') {
    throw new SsoError('failed', `The ${config.label} sign-in could not be completed.`);
  }
  return body.id_token;
};

const remoteKeys = new Map<string, JWTVerifyGetKey>();
const keysFor = (config: ProviderConfig): JWTVerifyGetKey => {
  let keys = remoteKeys.get(config.jwksUrl);
  if (!keys) {
    keys = createRemoteJWKSet(new URL(config.jwksUrl));
    remoteKeys.set(config.jwksUrl, keys);
  }
  return keys;
};

const issuerOk = (config: ProviderConfig, claims: JWTPayload): boolean => {
  if (config.id === 'google') {
    return claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
  }
  const tid = typeof claims.tid === 'string' ? claims.tid.toLowerCase() : '';
  if (!GUID.test(tid)) return false;
  if (config.tenantId && tid !== config.tenantId) return false;
  return claims.iss === `https://login.microsoftonline.com/${tid}/v2.0`;
};

/** Verifies signature, audience, issuer, expiry and nonce; returns the email. */
export const verifyIdToken = async (
  config: ProviderConfig,
  idToken: string,
  nonce: string,
  getKey: JWTVerifyGetKey = keysFor(config),
): Promise<{ email: string; subject: string }> => {
  let claims: JWTPayload;
  try {
    ({ payload: claims } = await jwtVerify(idToken, getKey, {
      audience: config.clientId,
      clockTolerance: 60,
    }));
  } catch {
    throw new SsoError('failed', 'The identity token was not valid.');
  }
  if (!issuerOk(config, claims) || claims.nonce !== nonce || !claims.sub) {
    throw new SsoError('failed', 'The identity token was not issued for this sign-in.');
  }
  const raw =
    config.id === 'google'
      ? claims.email_verified === true
        ? claims.email
        : undefined
      : (claims.email ?? claims.preferred_username);
  if (typeof raw !== 'string' || !raw.includes('@')) {
    throw new SsoError('failed', `Your ${config.label} account did not share a verified email.`);
  }
  return { email: raw.trim().toLowerCase(), subject: claims.sub };
};

export const domainAllowed = (email: string): boolean => {
  const list = (serverEnv.SSO_ALLOWED_DOMAINS ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  if (list.length === 0) return true;
  const domain = email.split('@')[1] ?? '';
  return list.includes(domain);
};
