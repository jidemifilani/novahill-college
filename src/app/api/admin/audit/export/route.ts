import { withStaffApi } from '@/lib/api/handler';
import { csvResponse, toCsv } from '@/lib/csv';
import { exportAuditLogs } from '@/server/audit-service';

export const GET = withStaffApi(['audit.export'], async ({ searchParams, actor }) => {
  const rows = await exportAuditLogs(actor, {
    action: searchParams.get('action') ?? undefined,
    entityType: searchParams.get('entityType') ?? undefined,
    q: searchParams.get('q')?.slice(0, 120) ?? undefined,
  });
  const csv = toCsv(
    [
      'Time (UTC)',
      'Actor type',
      'Actor',
      'Action',
      'Entity',
      'Entity id',
      'Label',
      'Before',
      'After',
      'IP address',
      'Request id',
    ],
    rows.map((row) => [
      row.createdAt.toISOString(),
      row.actorType,
      row.actorLabel,
      row.action,
      row.entityType,
      row.entityId,
      row.entityLabel,
      row.before ? JSON.stringify(row.before) : '',
      row.after ? JSON.stringify(row.after) : '',
      row.ipAddress,
      row.requestId,
    ]),
  );
  return csvResponse(`audit-log-${new Date().toISOString().slice(0, 10)}.csv`, csv);
});
