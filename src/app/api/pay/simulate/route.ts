import { z } from 'zod';

import { NotFoundError } from '@/lib/api/errors';
import { jsonOk } from '@/lib/api/responses';
import { parseBody, withApi } from '@/lib/api/handler';
import { db } from '@/lib/db';
import { simulateCheckout } from '@/server/payments/gateway';

const bodySchema = z.object({ reference: z.string().min(10).max(64), succeed: z.boolean() });

/** The development payment simulator's "Pay" and "Decline" buttons. */
export const POST = withApi(async ({ request }) => {
  const { reference, succeed } = await parseBody(request, bodySchema);
  const payment = await db.payment.findUnique({ where: { reference } });
  if (!payment || payment.status !== 'PENDING') throw new NotFoundError('Payment');
  simulateCheckout(reference, payment.amountKobo, succeed);
  return jsonOk({ redirectTo: `/pay/callback?reference=${encodeURIComponent(reference)}` });
});
