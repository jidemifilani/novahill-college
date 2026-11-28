import type { Metadata } from 'next';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { EmptyState, InlineAlert } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { CONCERN_STATUS_LABEL, REPORTER_ROLE_LABEL } from '@/lib/labels';
import { formatDateTime } from '@/lib/utils';
import { listConcerns } from '@/server/safeguarding-service';

export const metadata: Metadata = { title: 'Safeguarding', robots: { index: false } };

const TONE = {
  NEW: 'danger',
  ACKNOWLEDGED: 'warning',
  IN_PROGRESS: 'accent',
  CLOSED: 'neutral',
} as const;

export default async function SafeguardingAdminPage() {
  const user = await requireStaffPermission('safeguarding.manage');
  const { rows, open } = await listConcerns(actorFromUser(user), {});

  return (
    <>
      <AdminPageHeader
        title="Safeguarding"
        description="Concerns from the confidential form on the safeguarding page. Opening one is recorded in the audit log."
      />
      <InlineAlert tone="info" title="Confidential" live={false} className="mb-4">
        Do not copy concerns into email, WhatsApp or other systems. Record what you do here, and
        follow the safeguarding policy for contacting parents and the authorities.
      </InlineAlert>
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={ShieldCheck} title="No concerns reported">
            Concerns sent from the website appear here, and the safeguarding lead is emailed
            (without details) when one arrives.
          </EmptyState>
        </Card>
      ) : (
        <Table caption={`Safeguarding concerns: ${open} open`}>
          <thead>
            <tr>
              <Th>Reference</Th>
              <Th>Reported</Th>
              <Th>From</Th>
              <Th>About</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Tr key={row.id}>
                <Td>
                  <Link
                    href={`/admin/safeguarding/${row.id}`}
                    className="text-fg hover:text-accent-text font-mono font-medium underline-offset-2 hover:underline"
                  >
                    {row.reference}
                  </Link>
                  {row.urgent ? (
                    <Badge tone="danger" className="ml-2">
                      Urgent
                    </Badge>
                  ) : null}
                </Td>
                <Td className="text-muted whitespace-nowrap tabular-nums">
                  {formatDateTime(row.createdAt)}
                </Td>
                <Td className="text-sm">
                  {REPORTER_ROLE_LABEL[row.reporterRole]}
                  {row.anonymous ? (
                    <span className="text-muted block text-xs">Anonymous</span>
                  ) : null}
                </Td>
                <Td className="text-sm">{row.aboutName ?? '—'}</Td>
                <Td>
                  <Badge tone={TONE[row.status]}>{CONCERN_STATUS_LABEL[row.status]}</Badge>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
