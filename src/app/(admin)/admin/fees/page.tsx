import type { Metadata } from 'next';
import { Wallet } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { FEE_FREQUENCY_LABEL, FEE_GROUP_LABEL } from '@/lib/labels';
import { formatNaira } from '@/lib/money';
import { listAllFees } from '@/server/fee-service';

import { FeeDialog } from './fee-dialog';

export const metadata: Metadata = { title: 'Fees' };

const toNairaInput = (kobo: number) =>
  new Intl.NumberFormat('en-NG', {
    minimumFractionDigits: kobo % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(kobo / 100);

export default async function FeesPage() {
  const user = await requireStaffPermission('fee.manage');
  const fees = await listAllFees(actorFromUser(user));

  return (
    <>
      <AdminPageHeader
        title="Fees"
        description="The fee schedule on the admissions page. Changes appear on the website straight away."
        actions={
          <FeeDialog
            defaults={{
              label: '',
              group: 'ALL',
              amount: '',
              frequency: 'PER_TERM',
              note: '',
              sortOrder: 0,
              isActive: true,
            }}
          />
        }
      />
      {fees.length === 0 ? (
        <Card>
          <EmptyState icon={Wallet} title="No fees published">
            Add tuition for junior and senior secondary first, then levies and optional services.
          </EmptyState>
        </Card>
      ) : (
        <Table caption="Fee schedule">
          <thead>
            <tr>
              <Th>Fee</Th>
              <Th>Applies to</Th>
              <Th className="text-right">Amount</Th>
              <Th>Visibility</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {fees.map((fee) => (
              <Tr key={fee.id}>
                <Td>
                  <span className="text-fg font-medium">{fee.label}</span>
                  {fee.note ? <span className="text-subtle block text-xs">{fee.note}</span> : null}
                </Td>
                <Td className="text-muted">{FEE_GROUP_LABEL[fee.group]}</Td>
                <Td className="text-right tabular-nums">
                  {formatNaira(fee.amountKobo)}{' '}
                  <span className="text-subtle text-xs">{FEE_FREQUENCY_LABEL[fee.frequency]}</span>
                </Td>
                <Td>
                  {fee.isActive ? (
                    <Badge tone="success">Shown</Badge>
                  ) : (
                    <Badge tone="neutral">Hidden</Badge>
                  )}
                </Td>
                <Td>
                  <div className="flex justify-end gap-1">
                    <FeeDialog
                      feeId={fee.id}
                      defaults={{
                        label: fee.label,
                        group: fee.group,
                        amount: toNairaInput(fee.amountKobo),
                        frequency: fee.frequency,
                        note: fee.note ?? '',
                        sortOrder: fee.sortOrder,
                        isActive: fee.isActive,
                      }}
                    />
                    <ApiAction
                      endpoint={`/api/admin/fees/${fee.id}`}
                      method="DELETE"
                      variant="ghost"
                      success="Fee removed"
                      confirm={{
                        title: `Remove “${fee.label}”?`,
                        description: 'It disappears from the admissions page.',
                        confirmLabel: 'Remove',
                      }}
                    >
                      Remove
                    </ApiAction>
                  </div>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
