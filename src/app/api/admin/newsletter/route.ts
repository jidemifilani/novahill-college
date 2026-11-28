import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { saveIssue } from '@/server/newsletter-service';

export const POST = withStaffApi(['newsletter.manage'], async ({ request, actor }) => {
  const issue = await saveIssue(actor, null, await readJsonBody(request));
  return jsonCreated({ id: issue.id });
});
