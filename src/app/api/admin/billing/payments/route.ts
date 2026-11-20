import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { recordManualPayment } from '@/server/billing-service';

export const POST = withStaffApi(['payment.record'], async ({ request, actor }) => {
  const payment = await recordManualPayment(actor, await readJsonBody(request));
  return jsonCreated({ receiptNumber: payment.receiptNumber });
});
