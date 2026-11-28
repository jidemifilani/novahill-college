import { NotFoundError } from '@/lib/api/errors';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { isContentPageKey } from '@/lib/content/pages';
import { readJsonBody } from '@/lib/request';
import { savePageContent } from '@/server/site-content';

/** Saves one page of website content from the editor. */
export const PUT = withStaffApi<{ page: string }>(['content.manage'], async ({ request, params, actor }) => {
  if (!isContentPageKey(params.page)) throw new NotFoundError('Page');
  return jsonOk(await savePageContent(actor, params.page, await readJsonBody(request)));
});
