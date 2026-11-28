import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { deleteIssue, saveIssue } from '@/server/newsletter-service';

export const PATCH = withStaffApi<{ id: string }>(
  ['newsletter.manage'],
  async ({ request, params, actor }) => {
    const issue = await saveIssue(
      actor,
      idParam(params, 'Newsletter'),
      await readJsonBody(request),
    );
    return jsonOk({ id: issue.id });
  },
);

export const DELETE = withStaffApi<{ id: string }>(
  ['newsletter.manage'],
  async ({ params, actor }) => {
    await deleteIssue(actor, idParam(params, 'Newsletter'));
    return jsonOk({ deleted: true });
  },
);
