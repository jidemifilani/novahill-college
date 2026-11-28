import type { Metadata } from 'next';
import { DatabaseBackup, Download } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState, InlineAlert } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { formatDateTime } from '@/lib/utils';
import { KIND_LABEL, RETENTION, listBackups } from '@/server/backup-service';

export const metadata: Metadata = { title: 'Backups' };

const KIND_TONE = { WEEKLY: 'neutral', TERMLY: 'accent', SESSION: 'gold', MANUAL: 'success' } as const;

const size = (bytes: number) =>
  bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const count = (counts: unknown, table: string) =>
  typeof counts === 'object' && counts && table in counts
    ? Number((counts as Record<string, unknown>)[table]) || 0
    : 0;

export default async function BackupsPage() {
  const user = await requireStaffPermission('backup.manage');
  const backups = await listBackups(actorFromUser(user));

  return (
    <>
      <AdminPageHeader
        title="Backups"
        description="A complete copy of the school's records: every student (with photos and class history), result, report, payment, receipt, application and website page."
        actions={
          <ApiAction
            endpoint="/api/admin/backups"
            success="Backup made"
            variant="primary"
            size="md"
          >
            <DatabaseBackup aria-hidden size={16} strokeWidth={1.75} /> Back up now
          </ApiAction>
        }
      />
      <div className="mb-6 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card as="section" aria-labelledby="schedule-heading" className="flex flex-col gap-3">
          <h2 id="schedule-heading" className="text-fg text-lg font-semibold">
            When backups are made
          </h2>
          <ul className="text-muted flex list-disc flex-col gap-1.5 pl-5 text-sm">
            <li>
              <span className="text-fg font-medium">Weekly</span>, early on Monday morning. The
              last {RETENTION.WEEKLY} are kept.
            </li>
            <li>
              <span className="text-fg font-medium">End of term</span>, the night after a term&apos;s
              end date. The last {RETENTION.TERMLY} (three sessions) are kept.
            </li>
            <li>
              <span className="text-fg font-medium">End of session</span>, the night after a
              session ends. These are kept for good.
            </li>
            <li>
              <span className="text-fg font-medium">On demand</span>, with Back up now. The last{' '}
              {RETENTION.MANUAL} are kept.
            </li>
          </ul>
          <p className="text-muted text-sm">
            Live sign-ins, one-time links and the online payment keys are never included.
          </p>
        </Card>
        <InlineAlert tone="warning" title="Keep a copy away from this server" live={false}>
          These copies live in the same database they protect. Download the end-of-term and
          end-of-session backups and store them on an encrypted drive or in the school&apos;s
          cloud storage. Each file holds every family&apos;s personal data and the sign-in
          password hashes: keep it as carefully as the paper registers.
        </InlineAlert>
      </div>

      {backups.length === 0 ? (
        <Card>
          <EmptyState icon={DatabaseBackup} title="No backups yet">
            The first weekly backup is made tonight. Press Back up now to make one straight away.
          </EmptyState>
        </Card>
      ) : (
        <Table caption="Backups, newest first">
          <thead>
            <tr>
              <Th>Made</Th>
              <Th>Backup</Th>
              <Th>Students</Th>
              <Th>Size</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {backups.map((backup) => (
              <Tr key={backup.id}>
                <Td className="text-muted whitespace-nowrap tabular-nums">
                  {formatDateTime(backup.createdAt)}
                </Td>
                <Td>
                  <span className="flex flex-wrap items-center gap-2">
                    <Badge tone={KIND_TONE[backup.kind]}>{KIND_LABEL[backup.kind]}</Badge>
                    <span className="text-fg">{backup.label}</span>
                  </span>
                  <span
                    className="text-subtle block font-mono text-xs"
                    title={`SHA-256 ${backup.sha256}`}
                  >
                    SHA-256 {backup.sha256.slice(0, 16)}…
                  </span>
                </Td>
                <Td className="tabular-nums">{count(backup.counts, 'students')}</Td>
                <Td className="whitespace-nowrap tabular-nums">{size(backup.sizeBytes)}</Td>
                <Td>
                  <span className="flex flex-wrap gap-1">
                    <a
                      href={`/api/admin/backups/${backup.id}`}
                      download={backup.fileName}
                      className={buttonClasses('secondary', 'sm')}
                    >
                      <Download aria-hidden size={16} strokeWidth={1.75} /> Download
                    </a>
                    <ApiAction
                      endpoint={`/api/admin/backups/${backup.id}`}
                      method="DELETE"
                      success="Backup deleted"
                      variant="ghost"
                      confirm={{
                        title: 'Delete this backup?',
                        description: `"${backup.label}" is removed from the server for good. Copies you downloaded are not affected.`,
                        confirmLabel: 'Delete backup',
                        tone: 'danger',
                      }}
                    >
                      Delete
                    </ApiAction>
                  </span>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}

      <Card as="section" aria-labelledby="restore-heading" className="mt-6 flex flex-col gap-3">
        <h2 id="restore-heading" className="text-fg text-lg font-semibold">
          Restoring a backup
        </h2>
        <p className="text-muted text-sm">
          Restoring replaces the database, so it is done by the school&apos;s technical
          administrator from the server, not from this page. Check the file&apos;s SHA-256 against
          the one shown above, then run:
        </p>
        <pre className="bg-surface-strong text-fg overflow-x-auto rounded-lg p-3 text-sm">
          <code>pnpm backup:restore novahill-backup-….json.gz --confirm &lt;database name&gt; --wipe</code>
        </pre>
        <p className="text-muted text-sm">
          Without <code className="text-fg">--wipe</code> it only restores into an empty database
          (a fresh server after <code className="text-fg">pnpm prisma migrate deploy</code>). Add{' '}
          <code className="text-fg">--dry-run</code> to check a file without writing anything.
        </p>
      </Card>
    </>
  );
}
