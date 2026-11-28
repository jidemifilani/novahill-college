import { NextResponse, type NextRequest } from 'next/server';

import { logger } from '@/lib/logger';
import { reportError } from '@/lib/monitoring/error-reporter';
import { confirmPayment } from '@/server/payment-service';
import { verifyPaystackSignature } from '@/server/payments/gateway';
import { findProvider } from '@/server/payments/settings';

/**
 * Paystack server-to-server notifications. No CSRF token here: the request
 * comes from Paystack, and its HMAC-SHA512 signature over the raw body is
 * the proof. The event only prompts a fresh verify call, so even a valid
 * replayed event cannot apply money twice.
 */
export const POST = async (request: NextRequest) => {
  const paystack = await findProvider('paystack');
  if (!paystack) return new NextResponse(null, { status: 404 });
  const raw = await request.text();
  if (
    raw.length > 100_000 ||
    !verifyPaystackSignature(raw, request.headers.get('x-paystack-signature'), paystack.secretKey)
  ) {
    logger.warn('Paystack webhook with a bad signature was ignored');
    return new NextResponse(null, { status: 401 });
  }
  try {
    const event = JSON.parse(raw) as { event?: string; data?: { reference?: string } };
    if (event.event === 'charge.success' && typeof event.data?.reference === 'string') {
      await confirmPayment(event.data.reference, 'webhook');
    }
  } catch (error) {
    // Answer 500 so Paystack retries later.
    void reportError(error, { path: '/api/webhooks/paystack', method: 'POST', kind: 'webhook' });
    return new NextResponse(null, { status: 500 });
  }
  return new NextResponse(null, { status: 200 });
};
