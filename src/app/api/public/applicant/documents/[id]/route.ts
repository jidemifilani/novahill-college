import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withApi } from '@/lib/api/handler';
import { requireApplicant } from '@/lib/auth/applicant-request';
import { deleteApplicationDocument } from '@/server/applicant-service';

export const DELETE = withApi<{ id: string }>(async ({ request, params }) => {
  await deleteApplicationDocument(requireApplicant(request), idParam(params, 'Document'));
  return jsonOk({ deleted: true });
});
