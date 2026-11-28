import type { Metadata } from 'next';
import Link from 'next/link';
import { GraduationCap } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { ExportLink, SearchBox } from '@/components/admin/list-tools';
import { AdminPageHeader } from '@/components/admin/page-header';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { ALUMNI_OFFER_LABEL } from '@/lib/labels';
import { cn, formatDate } from '@/lib/utils';
import type { AlumniStatus } from '@/generated/prisma/enums';
import { listAlumni } from '@/server/alumni-service';

export const metadata: Metadata = { title: 'Alumni' };

const STATUS: { value: AlumniStatus | undefined; label: string }[] = [
  { value: 'PENDING', label: 'Waiting for review' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Not approved' },
  { value: undefined, label: 'Everyone' },
];
const TONE = { PENDING: 'accent', APPROVED: 'success', REJECTED: 'neutral' } as const;

export default async function AlumniAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const user = await requireStaffPermission('alumni.manage');
  const params = await searchParams;
  // Waiting for review by default; ?status=ALL shows everyone.
  const current: AlumniStatus | undefined =
    params.status === 'ALL'
      ? undefined
      : ((['PENDING', 'APPROVED', 'REJECTED'] as const).find((s) => s === params.status) ??
        'PENDING');
  const q = params.q?.trim().slice(0, 80) || undefined;
  const { rows, pending } = await listAlumni(actorFromUser(user), { status: current, q });

  return (
    <>
      <AdminPageHeader
        title="Alumni"
        description="Old students who signed up on the alumni page. Approve them, and choose which stories (shared with consent) appear on the website."
        actions={<ExportLink href="/api/admin/alumni/export" label="Export contacts" />}
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <nav aria-label="Filter by status" className="flex flex-wrap gap-1">
          {STATUS.map((item) => (
            <Link
              key={item.label}
              href={`/admin/alumni?status=${item.value ?? 'ALL'}${q ? `&q=${encodeURIComponent(q)}` : ''}`}
              aria-current={current === item.value ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 items-center rounded-md px-3 text-sm',
                current === item.value
                  ? 'bg-accent-soft text-fg font-semibold'
                  : 'text-muted hover:text-fg',
              )}
            >
              {item.label}
              {item.value === 'PENDING' && pending > 0 ? ` (${pending})` : ''}
            </Link>
          ))}
        </nav>
        <SearchBox
          action="/admin/alumni"
          defaultValue={q}
          placeholder="Name, email or occupation"
          hidden={{ status: current ?? 'ALL' }}
        />
      </div>
      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={GraduationCap}
            title={current === 'PENDING' ? 'Nobody waiting' : 'No alumni here'}
          >
            Sign-ups from the alumni page appear here for review.
          </EmptyState>
        </Card>
      ) : (
        <Table caption="Alumni">
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Class of</Th>
              <Th>Now</Th>
              <Th>Story</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Tr key={row.id}>
                <Td>
                  <span className="text-fg font-medium">
                    {row.firstName} {row.lastName}
                  </span>
                  <span className="text-muted block text-xs break-all">{row.email}</span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    <Badge tone={TONE[row.status]}>{row.status.toLowerCase()}</Badge>
                    {row.offers.map((offer) => (
                      <Badge key={offer} tone="neutral">
                        {ALUMNI_OFFER_LABEL[offer as keyof typeof ALUMNI_OFFER_LABEL] ?? offer}
                      </Badge>
                    ))}
                  </span>
                </Td>
                <Td className="tabular-nums">
                  {row.graduationYear}
                  {row.lastClass ? (
                    <span className="text-muted block text-xs">{row.lastClass}</span>
                  ) : null}
                </Td>
                <Td className="text-muted text-sm">
                  {[row.occupation, row.city].filter(Boolean).join(', ') || '—'}
                  <span className="text-subtle block text-xs">
                    Joined {formatDate(row.createdAt)}
                  </span>
                </Td>
                <Td className="max-w-sm text-sm">
                  {row.story ? (
                    <>
                      <p className="text-fg line-clamp-3">{row.story}</p>
                      <span className="text-subtle text-xs">
                        {row.storyConsent
                          ? row.storyPublished
                            ? 'Shown on the website'
                            : 'May be shown'
                          : 'Private: no consent to show'}
                      </span>
                    </>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </Td>
                <Td>
                  <span className="flex flex-col items-start gap-1">
                    {row.status !== 'APPROVED' ? (
                      <ApiAction
                        endpoint={`/api/admin/alumni/${row.id}`}
                        method="PATCH"
                        body={{ status: 'APPROVED', storyPublished: false }}
                        success="Approved"
                      >
                        Approve
                      </ApiAction>
                    ) : row.storyConsent && row.story ? (
                      <ApiAction
                        endpoint={`/api/admin/alumni/${row.id}`}
                        method="PATCH"
                        body={{ status: 'APPROVED', storyPublished: !row.storyPublished }}
                        success={
                          row.storyPublished ? 'Story hidden' : 'Story shown on the alumni page'
                        }
                      >
                        {row.storyPublished ? 'Hide story' : 'Show story'}
                      </ApiAction>
                    ) : null}
                    {row.status === 'PENDING' ? (
                      <ApiAction
                        endpoint={`/api/admin/alumni/${row.id}`}
                        method="PATCH"
                        body={{ status: 'REJECTED', storyPublished: false }}
                        success="Marked as not approved"
                        variant="ghost"
                      >
                        Not approve
                      </ApiAction>
                    ) : null}
                    <ApiAction
                      endpoint={`/api/admin/alumni/${row.id}`}
                      method="DELETE"
                      success="Removed"
                      variant="ghost"
                      confirm={{
                        title: `Remove ${row.firstName} ${row.lastName}?`,
                        description:
                          'Their details are deleted for good, as they would ask under data protection law.',
                        confirmLabel: 'Remove',
                        tone: 'danger',
                      }}
                    >
                      Remove
                    </ApiAction>
                  </span>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
