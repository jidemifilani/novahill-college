import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { addAssignment } from '@/server/academic-service';

export const POST = withStaffApi(['assignment.manage'], async ({ request, actor }) => {
  const created = await addAssignment(actor, await readJsonBody(request));
  return jsonCreated({ id: created.id });
});
