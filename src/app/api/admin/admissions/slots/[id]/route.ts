import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { updateAssessmentSlot } from '@/server/applicant-service';

export const PATCH = withStaffApi<{ id: string }>(
  ['application.update'],
  async ({ request, params, actor }) => {
    const slot = await updateAssessmentSlot(
      actor,
      idParam(params, 'Assessment session'),
      await readJsonBody(request),
    );
    return jsonOk({ id: slot.id });
  },
);
