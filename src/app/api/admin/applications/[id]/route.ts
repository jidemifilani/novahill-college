import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { archiveApplication, updateApplicationStatus } from '@/server/application-service';

type Params = { id: string };

export const PATCH = withStaffApi<Params>(
  ['application.update'],
  async ({ request, params, actor }) => {
    const updated = await updateApplicationStatus(
      actor,
      idParam(params, 'Application'),
      await readJsonBody(request),
    );
    return jsonOk({ id: updated.id, status: updated.status });
  },
);

export const DELETE = withStaffApi<Params>(['application.delete'], async ({ params, actor }) => {
  await archiveApplication(actor, idParam(params, 'Application'));
  return jsonOk({ archived: true });
});
