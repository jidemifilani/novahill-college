import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { createSubject } from '@/server/academic-service';

export const POST = withStaffApi(['subject.manage'], async ({ request, actor }) => {
  const created = await createSubject(actor, await readJsonBody(request));
  return jsonCreated({ id: created.id });
});
