import { NotFoundError } from '@/lib/api/errors';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { isUuid } from '@/lib/ids';
import { readJsonBody } from '@/lib/request';
import { actOnChat, deleteChat } from '@/server/whatsapp/chats';

/** Take over, hand back to the bot, mark as answered, or disconnect the parent. */
export const PATCH = withStaffApi<{ id: string }>(
  ['whatsapp.reply'],
  async ({ params, request, actor }) => {
    if (!isUuid(params.id)) throw new NotFoundError('Chat');
    await actOnChat(actor, params.id, await readJsonBody(request));
    return jsonOk({ saved: true });
  },
);

export const DELETE = withStaffApi<{ id: string }>(
  ['whatsapp.reply', 'message.delete'],
  async ({ params, actor }) => {
    if (!isUuid(params.id)) throw new NotFoundError('Chat');
    await deleteChat(actor, params.id);
    return jsonOk({ deleted: true });
  },
);
