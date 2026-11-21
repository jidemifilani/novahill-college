import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { revertPromotion } from '@/server/promotion-service';

export const POST = withStaffApi<{ id: string }>(['student.promote'], async ({ params, actor }) =>
  jsonOk(await revertPromotion(actor, idParam(params, 'Promotion'))),
);
