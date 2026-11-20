import type { Metadata } from 'next';
import { ScrollText } from 'lucide-react';

import { ExportLink } from '@/components/admin/list-tools';
import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { Pagination } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { can } from '@/lib/rbac/guard';
import { formatDateTime } from '@/lib/utils';
import { listAuditLogs } from '@/server/audit-service';

export const metadata: Metadata = { title: 'Audit log' };

const Diff = ({ before, after }: { before: unknown; after: unknown }) => {
  const b = (before ?? {}) as Record<string, unknown>;
  const a = (after ?? {}) as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
  if (keys.length === 0) return null;
  const show = (value: unknown) =>
    value === null || value === undefined
      ? '∅'
      : typeof value === 'object'
        ? JSON.stringify(value)
        : String(value);
  return (
    <details className="mt-2 text-xs">
      <summary className="text-accent-text cursor-pointer font-semibold">
        {keys.length} field{keys.length === 1 ? '' : 's'}
      </summary>
      <dl className="mt-2 grid gap-1">
        {keys.slice(0, 40).map((key) => (
          <div key={key} className="grid grid-cols-[minmax(6rem,auto)_1fr] gap-2">
            <dt className="text-subtle font-mono">{key}</dt>
            <dd className="text-fg font-mono break-all">
              {key in b ? (
                <span className="text-danger line-through decoration-1">{show(b[key])}</span>
              ) : null}
              {key in b && key in a ? ' → ' : null}
              {key in a ? <span className="text-success">{show(a[key])}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
};

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; entityType?: string; q?: string; page?: string }>;
}) {
  const user = await requireStaffPermission('audit.read');
  const params = await searchParams;
  const filters = {
    action: params.action?.slice(0, 64) || undefined,
    entityType: params.entityType?.slice(0, 48) || undefined,
    q: params.q?.trim().slice(0, 120) || undefined,
  };
  const page = Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1);
  const result = await listAuditLogs(actorFromUser(user), { ...filters, page, pageSize: 30 });
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const query = (next: Record<string, string | undefined>) =>
    new URLSearchParams(
      Object.entries({ ...filters, ...next }).filter((entry): entry is [string, string] =>
        Boolean(entry[1]),
      ),
    ).toString();

  return (
    <>
      <AdminPageHeader
        title="Audit log"
        description="Every change and sign-in, with who did it, from where, and what changed. Entries cannot be edited or deleted."
        actions={
          can(user, 'audit.export') ? (
            <ExportLink href={`/api/admin/audit/export?${query({})}`} />
          ) : null
        }
      />
      <form
        method="get"
        className="glass mb-6 grid items-end gap-3 rounded-lg p-4 sm:grid-cols-[1fr_1fr_1.5fr_auto]"
      >
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-fg font-medium">Action</span>
          <select
            name="action"
            defaultValue={filters.action ?? ''}
            className="border-line-strong bg-canvas-raised text-fg min-h-11 rounded-md border px-3"
          >
            <option value="">Any</option>
            {result.actions.map((action) => (
              <option key={action}>{action}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-fg font-medium">Record type</span>
          <select
            name="entityType"
            defaultValue={filters.entityType ?? ''}
            className="border-line-strong bg-canvas-raised text-fg min-h-11 rounded-md border px-3"
          >
            <option value="">Any</option>
            {result.entityTypes.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-fg font-medium">Who, what or IP</span>
          <input
            type="search"
            name="q"
            defaultValue={filters.q}
            className="border-line-strong bg-canvas-raised text-fg min-h-11 rounded-md border px-3 text-base"
          />
        </label>
        <button type="submit" className={buttonClasses('secondary', 'md')}>
          Filter
        </button>
      </form>

      {result.items.length === 0 ? (
        <Card>
          <EmptyState icon={ScrollText} title="No matching entries">
            Try clearing a filter.
          </EmptyState>
        </Card>
      ) : (
        <ol className="flex flex-col gap-2">
          {result.items.map((entry) => (
            <li key={entry.id} className="glass rounded-lg px-4 py-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <Badge
                  tone={
                    entry.action.includes('FAIL') ||
                    entry.action === 'LOCKED_OUT' ||
                    entry.action === 'DELETE'
                      ? 'danger'
                      : 'neutral'
                  }
                >
                  {entry.action}
                </Badge>
                <span className="text-fg font-medium">{entry.entityType}</span>
                {entry.entityLabel ? <span className="text-muted">{entry.entityLabel}</span> : null}
              </div>
              <p className="text-subtle mt-1 text-xs">
                {formatDateTime(entry.createdAt)} ·{' '}
                {entry.actorType === 'USER' ? '' : `${entry.actorType.toLowerCase()} `}
                {entry.actorLabel ?? 'unknown'}
                {entry.ipAddress ? ` · ${entry.ipAddress}` : ''}
              </p>
              <Diff before={entry.before} after={entry.after} />
            </li>
          ))}
        </ol>
      )}
      <div className="mt-4">
        <Pagination
          page={page}
          totalPages={totalPages}
          total={result.total}
          noun="entries"
          hrefFor={(target) => `/admin/audit?${query({ page: String(target) })}`}
        />
      </div>
    </>
  );
}
