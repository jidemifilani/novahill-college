import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { importStudents } from '@/server/import-service';

export const POST = withStaffApi(['student.create'], async ({ request, actor }) =>
  jsonOk(await importStudents(actor, await readJsonBody(request, 2_500_000))),
);
