import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { runPromotion } from '@/server/promotion-service';

export const POST = withStaffApi(['student.promote'], async ({ request, actor }) =>
  jsonOk(await runPromotion(actor, await readJsonBody(request))),
);
