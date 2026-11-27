import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { saveTimetable } from '@/server/timetable-service';

export const PUT = withStaffApi(['timetable.manage'], async ({ request, actor }) =>
  jsonOk(await saveTimetable(actor, await readJsonBody(request))),
);
