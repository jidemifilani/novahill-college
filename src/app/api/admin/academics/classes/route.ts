import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { createClass } from '@/server/academic-service';

export const POST = withStaffApi(['class.manage'], async ({ request, actor }) => {
  const created = await createClass(actor, await readJsonBody(request));
  return jsonCreated({ id: created.id });
});
