/**
 * Payment providers: names, key formats and the small pure rules shared by
 * the admin form, the services and the tests. No secrets live here.
 */

export const REAL_PROVIDERS = ['paystack', 'flutterwave'] as const;
export type RealProvider = (typeof REAL_PROVIDERS)[number];
export type ProviderName = RealProvider | 'simulator';

export const PROVIDER_LABEL: Record<ProviderName, string> = {
  paystack: 'Paystack',
  flutterwave: 'Flutterwave',
  simulator: 'Test checkout',
};

/** Database enum value for each provider. */
export const PROVIDER_ENUM = {
  paystack: 'PAYSTACK',
  flutterwave: 'FLUTTERWAVE',
  simulator: 'SIMULATOR',
} as const satisfies Record<ProviderName, string>;

export const providerFromEnum = (value: string): ProviderName =>
  value === 'PAYSTACK' ? 'paystack' : value === 'FLUTTERWAVE' ? 'flutterwave' : 'simulator';

/** Key shapes, from each provider's dashboard. */
export const KEY_PATTERNS = {
  paystackPublic: /^pk_(test|live)_[A-Za-z0-9]{10,}$/,
  paystackSecret: /^sk_(test|live)_[A-Za-z0-9]{10,}$/,
  flutterwavePublic: /^FLWPUBK(_TEST)?-[A-Za-z0-9]{10,}-X$/,
  flutterwaveSecret: /^FLWSECK(_TEST)?-[A-Za-z0-9]{10,}-X$/,
} as const;

export type KeyMode = 'test' | 'live';

/** Test or live, read from the key itself (sk_test_…, FLWSECK_TEST-…). */
export const keyMode = (key: string): KeyMode | null => {
  if (/^(sk|pk)_test_/.test(key) || /^FLW(SEC|PUB)K_TEST-/.test(key)) return 'test';
  if (/^(sk|pk)_live_/.test(key) || /^FLW(SEC|PUB)K-/.test(key)) return 'live';
  return null;
};

/**
 * What staff see instead of a saved secret: its last four characters
 * (before Flutterwave's fixed "-X" ending, which every key shares).
 */
export const lastFour = (secret: string): string => secret.replace(/-X$/, '').slice(-4);

// ── Flutterwave specifics ───────────────────────────────────────────────────

/** Flutterwave takes naira with up to two decimal places; we store kobo. */
export const koboToFlutterwaveAmount = (kobo: number): number => Math.round(kobo) / 100;

export const flutterwaveAmountToKobo = (amount: unknown): number =>
  typeof amount === 'number' && Number.isFinite(amount) ? Math.round(amount * 100) : 0;

export const mapFlutterwaveStatus = (status: unknown): 'success' | 'failed' | 'pending' => {
  if (status === 'successful') return 'success';
  if (status === 'failed' || status === 'cancelled' || status === 'error') return 'failed';
  return 'pending';
};

export const mapPaystackStatus = (status: unknown): 'success' | 'failed' | 'pending' => {
  if (status === 'success') return 'success';
  if (status === 'failed' || status === 'abandoned' || status === 'reversed') return 'failed';
  return 'pending';
};
