import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { idParam } from '@/lib/api/params';
import { deleteBackup, downloadBackup } from '@/server/backup-service';

/** Downloads the gzipped backup file. */
export const GET = withStaffApi<{ id: string }>(['backup.manage'], async ({ actor, params }) => {
  const backup = await downloadBackup(actor, idParam(params, 'Backup'));
  return new Response(new Uint8Array(backup.data), {
    headers: {
      'Content-Type': 'application/gzip',
      'Content-Length': String(backup.sizeBytes),
      'Content-Disposition': `attachment; filename="${backup.fileName}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Backup-SHA256': backup.sha256,
    },
  });
});

export const DELETE = withStaffApi<{ id: string }>(['backup.manage'], async ({ actor, params }) => {
  await deleteBackup(actor, idParam(params, 'Backup'));
  return jsonOk({ deleted: true });
});
