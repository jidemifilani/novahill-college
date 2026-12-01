import { NotFoundError } from '@/lib/api/errors';
import { withStaffApi } from '@/lib/api/handler';
import { jsonOk } from '@/lib/api/responses';
import { isContentPageKey } from '@/lib/content/pages';
import { readJsonBody } from '@/lib/request';
import { setPagePicture } from '@/server/site-content';

/** Swaps one picture on a page, from the Site pictures board. */
export const PUT = withStaffApi<{ page: string }>(
  ['content.manage'],
  async ({ request, params, actor }) => {
    if (!isContentPageKey(params.page)) throw new NotFoundError('Page');
    return jsonOk(await setPagePicture(actor, params.page, await readJsonBody(request)));
  },
);
