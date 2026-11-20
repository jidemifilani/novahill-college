import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { updateSubject } from '@/server/academic-service';

type Params = { id: string };

export const PATCH = withStaffApi<Params>(
  ['subject.manage'],
  async ({ request, params, actor }) => {
    const updated = await updateSubject(
      actor,
      idParam(params, 'Subject'),
      await readJsonBody(request),
    );
    return jsonOk({ id: updated.id });
  },
);
