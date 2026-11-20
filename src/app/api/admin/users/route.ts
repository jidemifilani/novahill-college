import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { createUser } from '@/server/user-service';

/** Creates a staff account. The temporary password is returned once and also emailed. */
export const POST = withStaffApi(['user.create', 'user.assign_roles'], async ({ request, actor }) =>
  jsonCreated(await createUser(actor, await readJsonBody(request))),
);
