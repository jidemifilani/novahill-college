import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { saveClub } from '@/server/club-service';

export const POST = withStaffApi(['club.manage'], async ({ request, actor }) => {
  const club = await saveClub(actor, null, await readJsonBody(request));
  return jsonCreated({ id: club.id });
});
