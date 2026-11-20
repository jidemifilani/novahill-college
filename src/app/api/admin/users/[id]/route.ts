import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { updateUser, archiveUser } from '@/server/user-service';

type Params = { id: string };

export const PATCH = withStaffApi<Params>(['user.update'], async ({ request, params, actor }) => {
  const updated = await updateUser(
    actor,
    idParam(params, 'Staff member'),
    await readJsonBody(request),
  );
  return jsonOk({ id: updated.id });
});

export const DELETE = withStaffApi<Params>(['user.delete'], async ({ params, actor }) => {
  await archiveUser(actor, idParam(params, 'Staff member'));
  return jsonOk({ deleted: true });
});
