import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { archiveMessage, updateMessage } from '@/server/message-service';

type Params = { id: string };

export const PATCH = withStaffApi<Params>(
  ['message.update'],
  async ({ request, params, actor }) => {
    const updated = await updateMessage(
      actor,
      idParam(params, 'Message'),
      await readJsonBody(request),
    );
    return jsonOk({ id: updated.id, status: updated.status });
  },
);

export const DELETE = withStaffApi<Params>(['message.delete'], async ({ params, actor }) => {
  await archiveMessage(actor, idParam(params, 'Message'));
  return jsonOk({ archived: true });
});
