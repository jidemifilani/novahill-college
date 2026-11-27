import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { deleteHomework } from '@/server/homework-service';

export const DELETE = withStaffApi<{ id: string }>(
  ['homework.manage'],
  async ({ params, actor }) => {
    await deleteHomework(actor, idParam(params, 'Homework'));
    return jsonOk({ deleted: true });
  },
);
