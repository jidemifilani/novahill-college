import { idParam } from '@/lib/api/params';
import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { assignRider } from '@/server/transport-service';

/** Puts a student on a stop of this route. */
export const POST = withStaffApi<{ id: string }>(
  ['transport.manage'],
  async ({ request, params, actor }) =>
    jsonCreated(await assignRider(actor, idParam(params, 'Route'), await readJsonBody(request))),
);
