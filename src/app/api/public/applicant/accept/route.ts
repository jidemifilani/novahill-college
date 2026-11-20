import { jsonOk } from '@/lib/api/responses';
import { withApi } from '@/lib/api/handler';
import { requireApplicant } from '@/lib/auth/applicant-request';
import { acceptOfferWithoutFee } from '@/server/payment-service';

/** Accepts an offer when the school charges no acceptance fee. */
export const POST = withApi(async ({ request }) => {
  await acceptOfferWithoutFee(requireApplicant(request));
  return jsonOk({ accepted: true });
});
