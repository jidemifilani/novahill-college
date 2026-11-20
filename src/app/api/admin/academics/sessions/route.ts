import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { createSession } from '@/server/academic-service';

export const POST = withStaffApi(['term.manage'], async ({ request, actor }) => {
  const created = await createSession(actor, await readJsonBody(request));
  return jsonCreated({ id: created.id });
});
