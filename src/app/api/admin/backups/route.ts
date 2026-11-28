import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { createManualBackup } from '@/server/backup-service';

/** Makes a backup now. Takes a few seconds; limited to a few an hour. */
export const POST = withStaffApi(['backup.manage'], async ({ actor }) => {
  const backup = await createManualBackup(actor);
  return jsonCreated({ id: backup.id, label: backup.label, sizeBytes: backup.sizeBytes });
});
