import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { setCurrentTerm } from '@/server/academic-service';

export const POST = withStaffApi<{ id: string }>(['term.manage'], async ({ params, actor }) => {
  const result = await setCurrentTerm(actor, idParam(params, 'Term'));
  return jsonOk(result ?? { done: true });
});
