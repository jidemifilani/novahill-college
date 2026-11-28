import { idParam } from '@/lib/api/params';
import { withStaffApi } from '@/lib/api/handler';
import { csvResponse, toCsv } from '@/lib/csv';
import { getRouteForStaff } from '@/server/transport-service';

/** The rider list for the driver and the bus attendant, stop by stop. */
export const GET = withStaffApi<{ id: string }>(['transport.manage'], async ({ params, actor }) => {
  const route = await getRouteForStaff(actor, idParam(params, 'Route'));
  const csv = toCsv(
    ['Stop', 'Pick-up', 'Drop-off', 'Admission number', 'Student', 'Class', 'Parent phone'],
    route.stops.flatMap((stop) =>
      stop.riders.map((rider) => [
        stop.name,
        stop.pickupTime,
        stop.dropoffTime,
        rider.admissionNumber,
        `${rider.firstName} ${rider.lastName}`,
        rider.class?.name ?? '',
        rider.guardianPhone,
      ]),
    ),
  );
  return csvResponse(`bus-${route.code}-riders.csv`, csv);
});
