import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { deleteExamResult } from '@/server/showcase-service';

export const DELETE = withStaffApi<{ id: string }>(['exam_result.manage'], async ({ params, actor }) => {
  await deleteExamResult(actor, idParam(params, 'Exam result'));
  return jsonOk({ deleted: true });
});
