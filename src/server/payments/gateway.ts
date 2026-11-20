import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';

import { isProduction, serverEnv } from '@/lib/env';

/**
 * Payment gateways behind one small interface (recommendation 21).
 *
 *  - paystack: the real thing. Card, bank transfer and USSD through Paystack's
 *    hosted checkout. Amounts are in kobo, as Paystack expects.
 *  - simulator: a local stand-in with its own checkout page, so the whole
 *    journey (pay, fail, receipt) can be tested without money or keys.
 *    Refused in production by the environment check.
 *  - off: online payment buttons are hidden.
 *
 * Whatever the browser says, money is only trusted after a server-side
 * verify call (or a signed webhook) confirms the exact amount.
 */

export type GatewayName = 'paystack' | 'simulator' | 'off';

export const gatewayName = (): GatewayName =>
  serverEnv.PAYMENTS_PROVIDER ?? (isProduction ? 'off' : 'simulator');

export const onlinePaymentsEnabled = () => gatewayName() !== 'off';

export type InitializeInput = {
  reference: string;
  amountKobo: number;
  email: string;
  callbackUrl: string;
  metadata: Record<string, string>;
};

export type VerifyResult = {
  status: 'success' | 'failed' | 'pending';
  amountKobo: number;
  currency: string;
  paidAt: Date | null;
  channel: string | null;
  providerReference: string | null;
  message: string | null;
};

export class GatewayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GatewayError';
  }
}

// ── Paystack ────────────────────────────────────────────────────────────────

const PAYSTACK = 'https://api.paystack.co';

const paystackFetch = async (path: string, init?: RequestInit) => {
  const response = await fetch(`${PAYSTACK}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${serverEnv.PAYSTACK_SECRET_KEY}`,
      'content-type': 'application/json',
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await response.json().catch(() => ({}))) as {
    status?: boolean;
    message?: string;
    data?: Record<string, unknown>;
  };
  if (!response.ok || body.status !== true || !body.data) {
    throw new GatewayError(body.message ?? `Paystack answered ${response.status}`);
  }
  return body.data;
};

const paystack = {
  initialize: async (input: InitializeInput) => {
    const data = await paystackFetch('/transaction/initialize', {
      method: 'POST',
      body: JSON.stringify({
        email: input.email,
        amount: input.amountKobo,
        currency: 'NGN',
        reference: input.reference,
        callback_url: input.callbackUrl,
        metadata: input.metadata,
      }),
    });
    if (typeof data.authorization_url !== 'string') {
      throw new GatewayError('Paystack did not return a checkout link');
    }
    return { authorizationUrl: data.authorization_url };
  },
  verify: async (reference: string): Promise<VerifyResult> => {
    const data = await paystackFetch(`/transaction/verify/${encodeURIComponent(reference)}`);
    const status =
      data.status === 'success'
        ? 'success'
        : data.status === 'failed' || data.status === 'abandoned' || data.status === 'reversed'
          ? 'failed'
          : 'pending';
    return {
      status,
      amountKobo: typeof data.amount === 'number' ? data.amount : 0,
      currency: typeof data.currency === 'string' ? data.currency : '',
      paidAt: typeof data.paid_at === 'string' ? new Date(data.paid_at) : null,
      channel: typeof data.channel === 'string' ? data.channel : null,
      providerReference: data.id !== undefined ? String(data.id) : null,
      message: typeof data.gateway_response === 'string' ? data.gateway_response : null,
    };
  },
};

/** Paystack signs webhook bodies with HMAC-SHA512 of the raw body and the secret key. */
export const verifyPaystackSignature = (rawBody: string, signature: string | null): boolean => {
  const secret = serverEnv.PAYSTACK_SECRET_KEY;
  if (!secret || !signature) return false;
  const expected = Buffer.from(createHmac('sha512', secret).update(rawBody).digest('hex'));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
};

// ── Simulator ───────────────────────────────────────────────────────────────

type SimulatedOutcome = { status: 'success' | 'failed'; amountKobo: number; at: Date };

// globalThis, so every route bundle in the dev server shares one ledger.
const ledger = ((globalThis as { __nhcPaySim?: Map<string, SimulatedOutcome> }).__nhcPaySim ??=
  new Map<string, SimulatedOutcome>());

const simulator = {
  initialize: async (input: InitializeInput) => ({
    authorizationUrl: `${serverEnv.APP_URL.replace(/\/$/, '')}/pay/simulate?reference=${encodeURIComponent(input.reference)}`,
  }),
  verify: async (reference: string): Promise<VerifyResult> => {
    const outcome = ledger.get(reference);
    return {
      status: outcome?.status ?? 'pending',
      amountKobo: outcome?.amountKobo ?? 0,
      currency: 'NGN',
      paidAt: outcome?.status === 'success' ? outcome.at : null,
      channel: outcome ? 'simulated' : null,
      providerReference: outcome ? `SIM-${reference.slice(-10)}` : null,
      message: outcome?.status === 'failed' ? 'Declined by the simulator' : null,
    };
  },
};

/** The simulator's checkout page calls this; tests call it directly. */
export const simulateCheckout = (reference: string, amountKobo: number, succeed: boolean) => {
  if (gatewayName() !== 'simulator') throw new GatewayError('The payment simulator is not active.');
  ledger.set(reference, { status: succeed ? 'success' : 'failed', amountKobo, at: new Date() });
};

export const gateway = () => {
  const name = gatewayName();
  if (name === 'paystack') return paystack;
  if (name === 'simulator') return simulator;
  throw new GatewayError('Online payments are switched off.');
};
