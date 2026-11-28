import { NextResponse, type NextRequest } from 'next/server';

import { logger } from '@/lib/logger';
import { reportError } from '@/lib/monitoring/error-reporter';
import { confirmPayment } from '@/server/payment-service';
import { verifyFlutterwaveHash } from '@/server/payments/gateway';
import { findProvider } from '@/server/payments/settings';

/**
 * Flutterwave server-to-server notifications. No CSRF token here: the request
 * comes from Flutterwave, and the verif-hash header (the secret hash set in
 * its dashboard) is the proof. The event only prompts a fresh verify call
 * against Flutterwave's API, so even a valid replayed event cannot apply
 * money twice, and a forged amount is never believed.
 */
export const POST = async (request: NextRequest) => {
  const flutterwave = await findProvider('flutterwave');
  if (!flutterwave) return new NextResponse(null, { status: 404 });
  const raw = await request.text();
  if (
    raw.length > 100_000 ||
    !verifyFlutterwaveHash(request.headers.get('verif-hash'), flutterwave.webhookHash)
  ) {
    logger.warn('Flutterwave webhook with a bad verif-hash was ignored');
    return new NextResponse(null, { status: 401 });
  }
  try {
    const event = JSON.parse(raw) as {
      event?: string;
      data?: { tx_ref?: string; txRef?: string };
      txRef?: string;
    };
    // Current webhooks: { event: 'charge.completed', data: { tx_ref } }; older ones: { txRef }.
    const reference = event.data?.tx_ref ?? event.data?.txRef ?? event.txRef;
    if (
      (event.event === undefined || event.event === 'charge.completed') &&
      typeof reference === 'string'
    ) {
      await confirmPayment(reference, 'webhook');
    }
  } catch (error) {
    // Answer 500 so Flutterwave retries later.
    void reportError(error, { path: '/api/webhooks/flutterwave', method: 'POST', kind: 'webhook' });
    return new NextResponse(null, { status: 500 });
  }
  return new NextResponse(null, { status: 200 });
};
