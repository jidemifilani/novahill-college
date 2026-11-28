import { ForbiddenError, NotFoundError } from '@/lib/api/errors';
import { idParam } from '@/lib/api/params';
import { withStaffApi } from '@/lib/api/handler';
import { can } from '@/lib/rbac/guard';
import type { PermissionKey } from '@/lib/rbac/permissions';
import { db } from '@/lib/db';
import { fileResponseHeaders } from '@/server/storage-service';

/** Which permission opens which kind of private file. */
const OWNER_PERMISSION: Partial<Record<string, PermissionKey>> = {
  Application: 'application.read',
  JobApplication: 'career.manage',
  PickupContact: 'pickup.check',
};

/** Private uploads, for staff whose role covers what the file belongs to. */
export const GET = withStaffApi<{ id: string }>('authenticated', async ({ params, user }) => {
  const file = await db.storedFile.findUnique({ where: { id: idParam(params, 'File') } });
  if (!file) throw new NotFoundError('File');
  const permission = OWNER_PERMISSION[file.ownerType];
  if (!file.isPublic && (!permission || !can(user, permission))) {
    throw new ForbiddenError('Your role does not include this file.');
  }
  return new Response(new Uint8Array(file.data), { headers: fileResponseHeaders(file) });
});
