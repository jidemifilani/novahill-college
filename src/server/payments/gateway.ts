import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';

import { isProduction, serverEnv } from '@/lib/env';
import {
  flutterwaveAmountToKobo,
  koboToFlutterwaveAmount,
  mapFlutterwaveStatus,
  mapPaystackStatus,
} from '@/lib/payments/providers';

import type { ResolvedProvider } from './settings';

/**
 * Payment gateways behind one small interface (recommendation 21).
 *
 *  - paystack: Paystack's hosted checkout. Amounts in kobo.
 *  - flutterwave: Flutterwave Standard (hosted checkout). Amounts in naira.
 *  - simulator: a local stand-in with its own checkout page, so the whole
 *    journey (pay, fail, receipt) can be tested without money or keys.
 *    Never available in production.
 *
 * Which providers are on, and their keys, come from settings.ts. Whatever
 * the browser says, money is only trusted after a server-side verify call
 * (or a verified webhook that prompts one) confirms the exact amount.
 */

export type InitializeInput = {
  reference: string;
  amountKobo: number;
  email: string;
  name: string;
  /** Shown on the provider's checkout page, e.g. the school's name. */
  title: string;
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

export type Gateway = {
  initialize: (input: InitializeInput) => Promise<{ authorizationUrl: string }>;
  verify: (reference: string) => Promise<VerifyResult>;
  /** A harmless authenticated call, to check that the keys work. */
  ping: () => Promise<void>;
};

export class GatewayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GatewayError';
  }
}

type Json = Record<string, unknown>;

const call = async (url: string, secretKey: string, init?: RequestInit) => {
  const response = await fetch(url, {
    ...init,
    headers: {
      authorization: `Bearer ${secretKey}`,
      'content-type': 'application/json',
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await response.json().catch(() => ({}))) as Json;
  return { ok: response.ok, status: response.status, body };
};

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);

// ── Paystack ────────────────────────────────────────────────────────────────

const PAYSTACK = 'https://api.paystack.co';

const paystack = (secretKey: string): Gateway => {
  const request = async (path: string, init?: RequestInit) => {
    const { ok, status, body } = await call(`${PAYSTACK}${path}`, secretKey, init);
    if (!ok || body.status !== true) {
      throw new GatewayError(text(body.message) ?? `Paystack answered ${status}`);
    }
    return body.data as Json | Json[] | undefined;
  };
  return {
    initialize: async (input) => {
      const data = (await request('/transaction/initialize', {
        method: 'POST',
        body: JSON.stringify({
          email: input.email,
          amount: input.amountKobo,
          currency: 'NGN',
          reference: input.reference,
          callback_url: input.callbackUrl,
          metadata: input.metadata,
        }),
      })) as Json | undefined;
      const url = text(data?.authorization_url);
      if (!url) throw new GatewayError('Paystack did not return a checkout link');
      return { authorizationUrl: url };
    },
    verify: async (reference) => {
      const data = ((await request(`/transaction/verify/${encodeURIComponent(reference)}`)) ??
        {}) as Json;
      return {
        status: mapPaystackStatus(data.status),
        amountKobo: typeof data.amount === 'number' ? data.amount : 0,
        currency: text(data.currency) ?? '',
        paidAt: text(data.paid_at) ? new Date(data.paid_at as string) : null,
        channel: text(data.channel),
        providerReference: data.id !== undefined ? String(data.id) : null,
        message: text(data.gateway_response),
      };
    },
    ping: async () => {
      await request('/transaction?perPage=1');
    },
  };
};

/** Paystack signs webhook bodies with HMAC-SHA512 of the raw body and the secret key. */
export const verifyPaystackSignature = (
  rawBody: string,
  signature: string | null,
  secretKey: string,
): boolean => {
  if (!secretKey || !signature) return false;
  const expected = Buffer.from(createHmac('sha512', secretKey).update(rawBody).digest('hex'));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
};

// ── Flutterwave ─────────────────────────────────────────────────────────────

const FLUTTERWAVE = 'https://api.flutterwave.com/v3';

const flutterwave = (secretKey: string): Gateway => {
  const request = async (path: string, init?: RequestInit) => {
    const { ok, status, body } = await call(`${FLUTTERWAVE}${path}`, secretKey, init);
    if (!ok || body.status !== 'success') {
      throw new GatewayError(text(body.message) ?? `Flutterwave answered ${status}`);
    }
    return body.data as Json | undefined;
  };
  return {
    initialize: async (input) => {
      const data = await request('/payments', {
        method: 'POST',
        body: JSON.stringify({
          tx_ref: input.reference,
          amount: koboToFlutterwaveAmount(input.amountKobo),
          currency: 'NGN',
          redirect_url: input.callbackUrl,
          customer: { email: input.email, name: input.name },
          customizations: { title: input.title },
          meta: input.metadata,
        }),
      });
      const url = text(data?.link);
      if (!url) throw new GatewayError('Flutterwave did not return a checkout link');
      return { authorizationUrl: url };
    },
    verify: async (reference) => {
      const { ok, body } = await call(
        `${FLUTTERWAVE}/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`,
        secretKey,
      );
      // Before the payer finishes, Flutterwave has no transaction for the reference yet.
      if (!ok || body.status !== 'success' || !body.data) {
        return {
          status: 'pending',
          amountKobo: 0,
          currency: '',
          paidAt: null,
          channel: null,
          providerReference: null,
          message: text(body.message),
        };
      }
      const data = body.data as Json;
      if (data.tx_ref !== reference)
        throw new GatewayError('Flutterwave returned another transaction');
      return {
        status: mapFlutterwaveStatus(data.status),
        amountKobo: flutterwaveAmountToKobo(data.amount),
        currency: text(data.currency) ?? '',
        paidAt: text(data.created_at) ? new Date(data.created_at as string) : null,
        channel: text(data.payment_type),
        providerReference: data.id !== undefined ? String(data.id) : null,
        message: text(data.processor_response),
      };
    },
    ping: async () => {
      await request('/balances/NGN');
    },
  };
};

/**
 * Flutterwave webhooks carry the secret hash set in its dashboard in the
 * verif-hash header. Constant-time comparison.
 */
export const verifyFlutterwaveHash = (given: string | null, expected: string | null): boolean => {
  if (!given || !expected) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

// ── Simulator ───────────────────────────────────────────────────────────────

type SimulatedOutcome = { status: 'success' | 'failed'; amountKobo: number; at: Date };

// globalThis, so every route bundle in the dev server shares one ledger.
const ledger = ((globalThis as { __nhcPaySim?: Map<string, SimulatedOutcome> }).__nhcPaySim ??=
  new Map<string, SimulatedOutcome>());

const simulator: Gateway = {
  initialize: async (input) => ({
    authorizationUrl: `${serverEnv.APP_URL.replace(/\/$/, '')}/pay/simulate?reference=${encodeURIComponent(input.reference)}`,
  }),
  verify: async (reference) => {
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
  ping: async () => undefined,
};

/** The simulator's checkout page calls this; tests call it directly. */
export const simulateCheckout = (reference: string, amountKobo: number, succeed: boolean) => {
  if (isProduction) throw new GatewayError('The payment simulator is not available.');
  ledger.set(reference, { status: succeed ? 'success' : 'failed', amountKobo, at: new Date() });
};

export const gatewayFor = (provider: ResolvedProvider): Gateway => {
  if (provider.name === 'paystack') return paystack(provider.secretKey);
  if (provider.name === 'flutterwave') return flutterwave(provider.secretKey);
  if (isProduction) throw new GatewayError('The payment simulator is not available.');
  return simulator;
};
