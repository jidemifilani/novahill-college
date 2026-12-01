import { jsonOk } from '@/lib/api/responses';
import { withParentApi } from '@/lib/api/handler';
import { createPortalCode, unlinkParent } from '@/server/whatsapp/family';

/** A one-time code the parent types into the WhatsApp chat. */
export const POST = withParentApi(async ({ guardian }) => jsonOk(await createPortalCode(guardian)));

/** Ends every WhatsApp connection of this parent account. */
export const DELETE = withParentApi(async ({ guardian }) => {
  await unlinkParent(guardian.id, guardian.email);
  return jsonOk({ ended: true });
});
