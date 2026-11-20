import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { createFee } from '@/server/fee-service';

export const POST = withStaffApi(['fee.manage'], async ({ request, actor }) => {
  const created = await createFee(actor, await readJsonBody(request));
  return jsonCreated({ id: created.id });
});
