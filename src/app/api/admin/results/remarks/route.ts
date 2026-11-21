import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { saveRemarksSheet } from '@/server/report-service';

export const PUT = withStaffApi(['report.comment'], async ({ request, actor }) =>
  jsonOk(await saveRemarksSheet(actor, await readJsonBody(request))),
);
