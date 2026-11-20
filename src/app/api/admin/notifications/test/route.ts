import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { sendTestNotification } from '@/server/notification-admin-service';

export const POST = withStaffApi(['setting.update'], async ({ request, actor }) =>
  jsonOk(await sendTestNotification(actor, await readJsonBody(request))),
);
