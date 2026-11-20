import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { createAssessmentSlot } from '@/server/applicant-service';

export const POST = withStaffApi(['application.update'], async ({ request, actor }) => {
  const slot = await createAssessmentSlot(actor, await readJsonBody(request));
  return jsonCreated({ id: slot.id });
});
