import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { createEvent } from '@/server/content-service';

export const POST = withStaffApi(['event.create'], async ({ request, actor }) => {
  const created = await createEvent(actor, await readJsonBody(request));
  return jsonCreated({ id: created.id });
});
