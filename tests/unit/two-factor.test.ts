import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';

import {
  createAuthorizationRequest,
  exchangeCode,
  readAuthorizationState,
  verifyIdToken,
  type ProviderConfig,
} from '@/lib/auth/oidc';
import {
  generateRecoveryCodes,
  keyedHash,
  normaliseRecoveryCode,
  openSecret,
  sealSecret,
} from '@/lib/auth/secret-box';
import {
  base32Decode,
  base32Encode,
  generateTotpSecret,
  hotp,
  otpauthUri,
  totpAt,
  verifyTotp,
} from '@/lib/auth/totp';

const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));

describe('TOTP (RFC 6238 test vectors, SHA-1)', () => {
  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
  ])('at t=%i the code is %s', (seconds, code) => {
    expect(totpAt(RFC_SECRET, new Date(seconds * 1000))).toBe(code);
  });

  it('matches RFC 4226 HOTP vectors', () => {
    const secret = Buffer.from('12345678901234567890');
    expect([0, 1, 2, 9].map((counter) => hotp(secret, counter))).toEqual([
      '755224',
      '287082',
      '359152',
      '520489',
    ]);
  });

  it('round-trips base32 and makes 160-bit secrets', () => {
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Decode(secret)).toHaveLength(20);
    expect(base32Encode(base32Decode(RFC_SECRET))).toBe(RFC_SECRET);
  });

  it('accepts one step of clock drift either way and nothing more', () => {
    const now = new Date(1_800_000_000_000);
    const step = Math.floor(now.getTime() / 30_000);
    const at = (offset: number) => new Date((step + offset) * 30_000 + 1000);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, at(-1)), { at: now })).toBe(step - 1);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, at(1)), { at: now })).toBe(step + 1);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, at(-2)), { at: now })).toBeNull();
  });

  it('refuses a code from a step that was already used (replay)', () => {
    const now = new Date(1_800_000_000_000);
    const code = totpAt(RFC_SECRET, now);
    const step = verifyTotp(RFC_SECRET, code, { at: now });
    expect(step).not.toBeNull();
    expect(verifyTotp(RFC_SECRET, code, { at: now, lastUsedStep: step })).toBeNull();
  });

  it('ignores junk input', () => {
    expect(verifyTotp(RFC_SECRET, '12345')).toBeNull();
    expect(verifyTotp(RFC_SECRET, 'abcdef')).toBeNull();
  });

  it('builds the URI authenticator apps scan', () => {
    const uri = otpauthUri(RFC_SECRET, 'ada@school.ng', 'Novahill');
    expect(uri).toMatch(/^otpauth:\/\/totp\/Novahill%3Aada%40school\.ng\?/);
    expect(uri).toContain(`secret=${RFC_SECRET}`);
    expect(uri).toContain('issuer=Novahill');
  });
});

describe('secret box', () => {
  const key = 'x'.repeat(48);

  it('seals and opens, and binds the purpose and key', () => {
    const sealed = sealSecret('JBSWY3DPEHPK3PXP', key, 'seed');
    expect(sealed).not.toContain('JBSWY3DPEHPK3PXP');
    expect(openSecret(sealed, key, 'seed')).toBe('JBSWY3DPEHPK3PXP');
    expect(openSecret(sealed, key, 'other-purpose')).toBeNull();
    expect(openSecret(sealed, 'y'.repeat(48), 'seed')).toBeNull();
  });

  it('detects tampering', () => {
    const sealed = sealSecret('secret', key, 'seed');
    const parts = sealed.split('.');
    const flipped = parts[3]?.startsWith('A') ? `B${parts[3].slice(1)}` : `A${parts[3]?.slice(1)}`;
    expect(openSecret([parts[0], parts[1], parts[2], flipped].join('.'), key, 'seed')).toBeNull();
  });

  it('makes readable, unique recovery codes and hashes them with the key', () => {
    const codes = generateRecoveryCodes(10);
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) expect(code).toMatch(/^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/);
    const first = codes[0] as string;
    expect(normaliseRecoveryCode(first.toLowerCase().replace('-', ' '))).toBe(
      first.replace('-', ''),
    );
    expect(keyedHash('ABC', key, 'r')).not.toBe(keyedHash('ABC', 'z'.repeat(48), 'r'));
  });
});

describe('OpenID Connect sign-in', () => {
  const tenant = '11111111-2222-3333-4444-555555555555';
  const config: ProviderConfig = {
    id: 'microsoft',
    label: 'Microsoft',
    authorizeUrl: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`,
    tokenUrl: 'https://login.example/token',
    jwksUrl: 'https://login.example/keys',
    clientId: 'client-123',
    clientSecret: 'secret',
    tenantId: tenant,
  };

  const setup = async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256');
    const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' };
    const keys = createLocalJWKSet({ keys: [jwk] });
    const sign = (claims: Record<string, unknown>, audience = config.clientId) =>
      new SignJWT(claims)
        .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
        .setAudience(audience)
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(privateKey);
    return { keys, sign };
  };

  const good = {
    iss: `https://login.microsoftonline.com/${tenant}/v2.0`,
    tid: tenant,
    sub: 'abc',
    nonce: 'n-1',
    preferred_username: 'Ada@School.NG',
  };

  it('accepts a correct token and returns the lower-cased email', async () => {
    const { keys, sign } = await setup();
    const result = await verifyIdToken(config, await sign(good), 'n-1', keys);
    expect(result.email).toBe('ada@school.ng');
  });

  it.each([
    ['a different nonce', { ...good, nonce: 'other' }, undefined],
    [
      'another tenant',
      {
        ...good,
        tid: '99999999-2222-3333-4444-555555555555',
        iss: 'https://login.microsoftonline.com/99999999-2222-3333-4444-555555555555/v2.0',
      },
      undefined,
    ],
    ['another audience', good, 'someone-else'],
  ])('rejects %s', async (_name, claims, audience) => {
    const { keys, sign } = await setup();
    await expect(
      verifyIdToken(config, await sign(claims, audience), 'n-1', keys),
    ).rejects.toThrow();
  });

  it('rejects a Google account whose email is not verified', async () => {
    const { keys, sign } = await setup();
    const google: ProviderConfig = { ...config, id: 'google', label: 'Google', tenantId: null };
    const token = await sign({
      iss: 'https://accounts.google.com',
      sub: 'g1',
      nonce: 'n-1',
      email: 'ada@school.ng',
      email_verified: false,
    });
    await expect(verifyIdToken(google, token, 'n-1', keys)).rejects.toThrow(/verified email/);
  });

  it('keeps state, nonce and the PKCE verifier in a sealed cookie bound to the provider', () => {
    const request = createAuthorizationRequest(config, '/admin/results');
    const url = new URL(request.url);
    const state = url.searchParams.get('state');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    const opened = readAuthorizationState(request.cookie, 'microsoft', state);
    expect(opened.next).toBe('/admin/results');
    expect(url.searchParams.get('nonce')).toBe(opened.n);
    expect(() => readAuthorizationState(request.cookie, 'microsoft', 'forged')).toThrow();
    expect(() => readAuthorizationState(request.cookie, 'google', state)).toThrow();
    expect(() => readAuthorizationState(undefined, 'microsoft', state)).toThrow();
  });

  it('exchanges the code with the PKCE verifier', async () => {
    let sent: URLSearchParams | null = null;
    const fake = (async (_url: string, init?: RequestInit) => {
      sent = init?.body as URLSearchParams;
      return new Response(JSON.stringify({ id_token: 'token-value' }), { status: 200 });
    }) as typeof fetch;
    expect(await exchangeCode(config, 'code-1', 'verifier-1', fake)).toBe('token-value');
    expect(sent!.get('code_verifier')).toBe('verifier-1');
    expect(sent!.get('grant_type')).toBe('authorization_code');
  });
});
