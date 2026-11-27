import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { saveExamResult } from '@/server/showcase-service';

export const PUT = withStaffApi(['exam_result.manage'], async ({ request, actor }) => {
  const row = await saveExamResult(actor, await readJsonBody(request));
  return jsonOk({ id: row.id });
});
