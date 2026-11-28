import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Users } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { ExportLink } from '@/components/admin/list-tools';
import { AdminPageHeader } from '@/components/admin/page-header';
import { EmptyState } from '@/components/ui/feedback';
import { Card } from '@/components/ui/surface';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { getRouteForStaff } from '@/server/transport-service';

import { RouteForm } from '../route-form';
import { RiderForm } from './rider-form';

export const metadata: Metadata = { title: 'Bus route' };

export default async function RoutePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('transport.manage');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let route;
  try {
    route = await getRouteForStaff(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const riders = route.stops.reduce((sum, stop) => sum + stop.riders.length, 0);

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/transport', label: 'School bus' }}
        title={`${route.code}: ${route.name}`}
        description={`${riders} of ${route.seats} seats taken`}
        actions={
          <>
            <ExportLink href={`/api/admin/transport/${route.id}/export`} label="Rider list (CSV)" />
            <ApiAction
              endpoint={`/api/admin/transport/${route.id}`}
              method="DELETE"
              success="Route deleted"
              redirectTo="/admin/transport"
              variant="ghost"
              confirm={{
                title: `Delete route ${route.code}?`,
                description: 'It leaves the website, and its riders are taken off the bus.',
                confirmLabel: 'Delete route',
                tone: 'danger',
              }}
            >
              Delete
            </ApiAction>
          </>
        }
      />
      <div className="grid gap-6 2xl:grid-cols-[1.3fr_1fr]">
        <RouteForm
          routeId={route.id}
          defaults={{
            code: route.code,
            name: route.name,
            description: route.description ?? '',
            morningDeparts: route.morningDeparts,
            afternoonDeparts: route.afternoonDeparts,
            feePerTermNaira: route.feePerTermKobo / 100,
            seats: route.seats,
            driverName: route.driverName ?? '',
            driverPhone: route.driverPhone ?? '',
            isActive: route.isActive,
            stops: route.stops.map((stop) => ({
              id: stop.id,
              name: stop.name,
              landmark: stop.landmark ?? '',
              pickupTime: stop.pickupTime,
              dropoffTime: stop.dropoffTime,
            })),
          }}
        />
        <section aria-labelledby="riders-heading" className="flex flex-col gap-4">
          <h2 id="riders-heading" className="text-title text-fg">
            Riders
          </h2>
          <Card>
            <RiderForm
              routeId={route.id}
              stops={route.stops.map((stop) => ({ id: stop.id, name: stop.name }))}
            />
          </Card>
          {riders === 0 ? (
            <Card>
              <EmptyState icon={Users} title="Nobody on this bus yet">
                Add students by admission number; parents then see the stop in the parent portal.
              </EmptyState>
            </Card>
          ) : (
            route.stops
              .filter((stop) => stop.riders.length > 0)
              .map((stop) => (
                <Card
                  key={stop.id}
                  as="section"
                  aria-labelledby={`stop-${stop.id}`}
                  className="flex flex-col gap-2"
                >
                  <h3 id={`stop-${stop.id}`} className="text-fg font-semibold">
                    {stop.name}{' '}
                    <span className="text-muted text-sm font-normal">
                      · {stop.pickupTime} / {stop.dropoffTime}
                    </span>
                  </h3>
                  <ul className="flex flex-col">
                    {stop.riders.map((rider) => (
                      <li
                        key={rider.id}
                        className="border-line flex flex-wrap items-center justify-between gap-2 border-t py-2 first:border-t-0"
                      >
                        <span className="text-fg text-sm">
                          {rider.firstName} {rider.lastName}{' '}
                          <span className="text-muted">
                            · {rider.admissionNumber} · {rider.class?.name ?? 'No class'}
                          </span>
                        </span>
                        <ApiAction
                          endpoint={`/api/admin/transport/riders/${rider.id}`}
                          method="DELETE"
                          success="Taken off the bus"
                          variant="ghost"
                        >
                          Remove
                        </ApiAction>
                      </li>
                    ))}
                  </ul>
                </Card>
              ))
          )}
        </section>
      </div>
    </>
  );
}
