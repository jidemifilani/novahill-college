import type { Metadata } from 'next';
import Link from 'next/link';
import { Bus, ExternalLink, Plus } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { formatNaira } from '@/lib/money';
import { listRoutesForStaff } from '@/server/transport-service';

export const metadata: Metadata = { title: 'School bus' };

export default async function TransportAdminPage() {
  const user = await requireStaffPermission('transport.manage');
  const routes = await listRoutesForStaff(actorFromUser(user));

  return (
    <>
      <AdminPageHeader
        title="School bus"
        description="Routes, stops, times and fees for the School bus page, and which students ride each bus."
        actions={
          <>
            <Link href="/transport" target="_blank" className={buttonClasses('secondary', 'sm')}>
              <ExternalLink aria-hidden size={16} strokeWidth={1.75} /> View page
            </Link>
            <Link href="/admin/transport/new" className={buttonClasses('primary', 'sm')}>
              <Plus aria-hidden size={16} strokeWidth={1.75} /> New route
            </Link>
          </>
        }
      />
      {routes.length === 0 ? (
        <Card>
          <EmptyState icon={Bus} title="No routes yet">
            Add the school&apos;s bus routes with their stops and times; they appear on the School
            bus page straight away.
          </EmptyState>
        </Card>
      ) : (
        <Table caption="Bus routes">
          <thead>
            <tr>
              <Th>Route</Th>
              <Th>Stops</Th>
              <Th>Riders</Th>
              <Th>Fee per term</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {routes.map((route) => (
              <Tr key={route.id}>
                <Td>
                  <Link
                    href={`/admin/transport/${route.id}`}
                    className="text-fg hover:text-accent-text font-medium underline-offset-2 hover:underline"
                  >
                    {route.code}: {route.name}
                  </Link>
                  {route.driverName ? (
                    <span className="text-muted block text-xs">Driver: {route.driverName}</span>
                  ) : null}
                </Td>
                <Td className="tabular-nums">{route._count.stops}</Td>
                <Td className="tabular-nums">
                  {route.riders} of {route.seats}
                </Td>
                <Td className="tabular-nums">{formatNaira(route.feePerTermKobo)}</Td>
                <Td>
                  {route.isActive ? (
                    <Badge tone="success">Running</Badge>
                  ) : (
                    <Badge tone="neutral">Not running</Badge>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
