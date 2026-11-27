import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { createHomework } from '@/server/homework-service';

export const POST = withStaffApi(['homework.manage'], async ({ request, actor }) => {
  const row = await createHomework(actor, await readJsonBody(request));
  return jsonCreated({ id: row.id });
});
