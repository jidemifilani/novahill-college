import { NotFoundError } from '@/lib/api/errors';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { isUuid } from '@/lib/ids';
import { readJsonBody } from '@/lib/request';
import { replyToChat } from '@/server/whatsapp/chats';

export const POST = withStaffApi<{ id: string }>(
  ['whatsapp.reply'],
  async ({ params, request, actor }) => {
    if (!isUuid(params.id)) throw new NotFoundError('Chat');
    await replyToChat(actor, params.id, await readJsonBody(request));
    return jsonOk({ sent: true });
  },
);
