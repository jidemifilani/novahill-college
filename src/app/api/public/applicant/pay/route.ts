import { z } from 'zod';

import { jsonOk } from '@/lib/api/responses';
import { parseBody, withApi } from '@/lib/api/handler';
import { requireApplicant } from '@/lib/auth/applicant-request';
import { startApplicantPayment } from '@/server/payment-service';

const bodySchema = z.object({
  purpose: z.enum(['APPLICATION_FEE', 'ACCEPTANCE_FEE']),
  provider: z.enum(['paystack', 'flutterwave', 'simulator']).optional(),
});

/** Starts checkout for the application or acceptance fee. */
export const POST = withApi(async ({ request }) => {
  const applicationId = requireApplicant(request);
  const { purpose, provider } = await parseBody(request, bodySchema);
  return jsonOk(await startApplicantPayment(applicationId, purpose, provider));
});
