import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { createAnnouncement } from '@/server/announcement-service';

export const POST = withStaffApi(['announcement.create'], async ({ request, actor }) => {
  const created = await createAnnouncement(actor, await readJsonBody(request));
  return jsonCreated({ id: created.id });
});
