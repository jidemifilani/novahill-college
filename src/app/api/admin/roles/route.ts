import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { createRole } from '@/server/role-service';

export const POST = withStaffApi(['role.create'], async ({ request, actor }) => {
  const created = await createRole(actor, await readJsonBody(request));
  return jsonCreated({ id: created.id });
});
