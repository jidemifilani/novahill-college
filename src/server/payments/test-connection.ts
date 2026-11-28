import 'server-only';

import { PreconditionFailedError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { logger } from '@/lib/logger';
import { PROVIDER_LABEL } from '@/lib/payments/providers';
import { enforceRateLimit } from '@/lib/rate-limit';
import { assertCan } from '@/lib/rbac/guard';
import { paymentTestSchema } from '@/lib/validation/payments';

import type { ServiceActor } from '../types';
import { GatewayError, gatewayFor } from './gateway';
import { findProvider } from './settings';

/**
 * "Test connection" on the Online payments page: one harmless authenticated
 * call (Paystack: list one transaction; Flutterwave: read the NGN balance)
 * that proves the saved secret key works, before parents meet an error.
 */
export const testProviderConnection = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'payment.configure');
  const { provider } = parseWith(paymentTestSchema, input);
  await enforceRateLimit('payment-test', actor.id);
  const label = PROVIDER_LABEL[provider];
  const resolved = await findProvider(provider);
  if (!resolved) throw new PreconditionFailedError(`Save the ${label} secret key first.`);
  try {
    await gatewayFor(resolved).ping();
  } catch (error) {
    logger.warn('Payment provider connection test failed', { provider, error });
    throw new PreconditionFailedError(
      error instanceof GatewayError
        ? `${label} turned the key down: ${error.message}. Copy the secret key again from the ${label} dashboard.`
        : `Could not reach ${label}. Check the server's internet connection and try again.`,
    );
  }
  return {
    provider,
    mode: resolved.mode,
    message: `${label} accepted the ${resolved.mode === 'live' ? 'live' : 'test'} key.`,
  };
};
