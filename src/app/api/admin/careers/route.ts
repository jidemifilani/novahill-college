import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { saveJob } from '@/server/careers-service';

export const POST = withStaffApi(['career.manage'], async ({ request, actor }) => {
  const job = await saveJob(actor, null, await readJsonBody(request));
  return jsonCreated({ id: job.id, slug: job.slug });
});
