import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { createTerm } from '@/server/academic-service';

export const POST = withStaffApi(['term.manage'], async ({ request, actor }) => {
  const created = await createTerm(actor, await readJsonBody(request));
  return jsonCreated({ id: created.id });
});
