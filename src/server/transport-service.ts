import 'server-only';

import { ConflictError, NotFoundError, ValidationError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { formatNaira } from '@/lib/money';
import { assertCan } from '@/lib/rbac/guard';
import { busRouteSchema, riderSchema } from '@/lib/validation/operations';

import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * School bus routes (recommendation 54): published with their stops, times
 * and termly fee on /transport; staff assign students to stops, and parents
 * see their child's stop. Driver details stay in the staff area.
 */

const stopOrder = { orderBy: { sortOrder: 'asc' as const } };

/** Active routes for the public page, without driver details. */
export const listPublicRoutes = () =>
  db.busRoute.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    select: {
      id: true,
      code: true,
      name: true,
      description: true,
      morningDeparts: true,
      afternoonDeparts: true,
      feePerTermKobo: true,
      seats: true,
      stops: {
        ...stopOrder,
        select: { id: true, name: true, landmark: true, pickupTime: true, dropoffTime: true },
      },
      _count: { select: { stops: true } },
    },
  });

/** Seats left on each active route (riders counted through their stops). */
export const seatsTaken = async (routeIds: string[]) => {
  const rows = await db.student.groupBy({
    by: ['busStopId'],
    where: { busStop: { routeId: { in: routeIds } }, deletedAt: null, status: 'ACTIVE' },
    _count: true,
  });
  const stops = await db.busStop.findMany({
    where: { routeId: { in: routeIds } },
    select: { id: true, routeId: true },
  });
  const routeOf = new Map(stops.map((stop) => [stop.id, stop.routeId]));
  const taken = new Map<string, number>();
  for (const row of rows) {
    const route = row.busStopId ? routeOf.get(row.busStopId) : undefined;
    if (route) taken.set(route, (taken.get(route) ?? 0) + row._count);
  }
  return taken;
};

/** A student's bus, for the parent portal. */
export const busForStudent = (studentId: string) =>
  db.student
    .findUnique({
      where: { id: studentId },
      select: {
        busStop: {
          select: {
            name: true,
            pickupTime: true,
            dropoffTime: true,
            route: { select: { code: true, name: true, isActive: true } },
          },
        },
      },
    })
    .then((row) => (row?.busStop?.route.isActive ? row.busStop : null));

// ── Staff ───────────────────────────────────────────────────────────────────

export const listRoutesForStaff = async (actor: ServiceActor) => {
  assertCan(actor, 'transport.manage');
  const routes = await db.busRoute.findMany({
    orderBy: [{ isActive: 'desc' }, { sortOrder: 'asc' }, { code: 'asc' }],
    include: { _count: { select: { stops: true } } },
  });
  const taken = await seatsTaken(routes.map((route) => route.id));
  return routes.map((route) => ({ ...route, riders: taken.get(route.id) ?? 0 }));
};

export const getRouteForStaff = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'transport.manage');
  const route = await db.busRoute.findUnique({
    where: { id },
    include: {
      stops: {
        ...stopOrder,
        include: {
          riders: {
            where: { deletedAt: null },
            orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
            select: {
              id: true,
              admissionNumber: true,
              firstName: true,
              lastName: true,
              status: true,
              guardianPhone: true,
              class: { select: { name: true } },
            },
          },
        },
      },
    },
  });
  if (!route) throw new NotFoundError('Route');
  return route;
};

const snapshot = (route: {
  code: string;
  name: string;
  feePerTermKobo: number;
  seats: number;
  isActive: boolean;
  morningDeparts: string;
  afternoonDeparts: string;
}) => ({
  code: route.code,
  name: route.name,
  fee: formatNaira(route.feePerTermKobo),
  seats: route.seats,
  active: route.isActive,
  times: `${route.morningDeparts} / ${route.afternoonDeparts}`,
});

export const saveRoute = async (actor: ServiceActor, id: string | null, input: unknown) => {
  assertCan(actor, 'transport.manage');
  const data = parseWith(busRouteSchema, input);
  const clash = await db.busRoute.findFirst({
    where: { code: data.code, ...(id ? { id: { not: id } } : {}) },
    select: { id: true },
  });
  if (clash) {
    throw new ConflictError('Another route already uses that code.', [
      { path: 'code', message: 'Choose a different code.' },
    ]);
  }
  const values = {
    code: data.code,
    name: data.name,
    description: data.description ?? null,
    morningDeparts: data.morningDeparts,
    afternoonDeparts: data.afternoonDeparts,
    feePerTermKobo: data.feePerTermNaira * 100,
    seats: data.seats,
    driverName: data.driverName ?? null,
    driverPhone: data.driverPhone ?? null,
    isActive: data.isActive,
  };

  return db.$transaction(async (tx) => {
    const before = id ? await tx.busRoute.findUnique({ where: { id } }) : null;
    if (id && !before) throw new NotFoundError('Route');
    const route = id
      ? await tx.busRoute.update({ where: { id }, data: values })
      : await tx.busRoute.create({ data: values });

    // Stops: keep the ones still listed (by id), add new ones, remove the rest.
    const existing = await tx.busStop.findMany({
      where: { routeId: route.id },
      select: { id: true },
    });
    const known = new Set(existing.map((stop) => stop.id));
    const kept = new Set<string>();
    for (const [index, stop] of data.stops.entries()) {
      const stopValues = {
        name: stop.name,
        landmark: stop.landmark ?? null,
        pickupTime: stop.pickupTime,
        dropoffTime: stop.dropoffTime,
        sortOrder: index,
      };
      if (stop.id && known.has(stop.id)) {
        await tx.busStop.update({ where: { id: stop.id }, data: stopValues });
        kept.add(stop.id);
      } else {
        await tx.busStop.create({ data: { ...stopValues, routeId: route.id } });
      }
    }
    const removed = [...known].filter((stopId) => !kept.has(stopId));
    if (removed.length > 0) {
      // Students at a removed stop simply lose their stop (onDelete: SetNull).
      await tx.busStop.deleteMany({ where: { id: { in: removed } } });
    }

    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: id ? 'UPDATE' : 'CREATE',
        entityType: 'BusRoute',
        entityId: route.id,
        entityLabel: `${route.code} ${route.name}`,
        before: before ? snapshot(before) : undefined,
        after: { ...snapshot(route), stops: data.stops.length, stopsRemoved: removed.length },
        ...auditContextFor(actor),
      },
      tx,
    );
    return route;
  });
};

export const deleteRoute = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'transport.manage');
  await db.$transaction(async (tx) => {
    const route = await tx.busRoute.findUnique({ where: { id } });
    if (!route) throw new NotFoundError('Route');
    await tx.busRoute.delete({ where: { id } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'BusRoute',
        entityId: id,
        entityLabel: `${route.code} ${route.name}`,
        before: snapshot(route),
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

/** Puts a student on a stop of this route (moving them off any other). */
export const assignRider = async (actor: ServiceActor, routeId: string, input: unknown) => {
  assertCan(actor, 'transport.manage');
  const data = parseWith(riderSchema, input);
  return db.$transaction(async (tx) => {
    const stop = await tx.busStop.findFirst({
      where: { id: data.stopId, routeId },
      include: { route: { select: { code: true, seats: true } } },
    });
    if (!stop)
      throw new ValidationError([{ path: 'stopId', message: 'Choose a stop on this route.' }]);
    const student = await tx.student.findFirst({
      where: {
        admissionNumber: { equals: data.admissionNumber, mode: 'insensitive' },
        deletedAt: null,
      },
      select: {
        id: true,
        admissionNumber: true,
        firstName: true,
        lastName: true,
        busStopId: true,
        status: true,
      },
    });
    if (!student) {
      throw new ValidationError([
        { path: 'admissionNumber', message: 'No current student has that admission number.' },
      ]);
    }
    const onRoute = await tx.student.count({
      where: {
        busStop: { routeId },
        deletedAt: null,
        status: 'ACTIVE',
        id: { not: student.id },
      },
    });
    if (onRoute >= stop.route.seats) {
      throw new ConflictError(
        `Route ${stop.route.code} is full (${stop.route.seats} seats). Add seats or choose another route.`,
      );
    }
    await tx.student.update({ where: { id: student.id }, data: { busStopId: stop.id } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'Student',
        entityId: student.id,
        entityLabel: `${student.admissionNumber} ${student.firstName} ${student.lastName}`,
        before: { busStop: student.busStopId },
        after: { busStop: `${stop.route.code}: ${stop.name}` },
        ...auditContextFor(actor),
      },
      tx,
    );
    return { studentId: student.id };
  });
};

export const removeRider = async (actor: ServiceActor, studentId: string) => {
  assertCan(actor, 'transport.manage');
  await db.$transaction(async (tx) => {
    const student = await tx.student.findUnique({
      where: { id: studentId },
      select: {
        admissionNumber: true,
        firstName: true,
        lastName: true,
        busStop: { select: { name: true, route: { select: { code: true } } } },
      },
    });
    if (!student) throw new NotFoundError('Student');
    if (!student.busStop) return;
    await tx.student.update({ where: { id: studentId }, data: { busStopId: null } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'Student',
        entityId: studentId,
        entityLabel: `${student.admissionNumber} ${student.firstName} ${student.lastName}`,
        before: { busStop: `${student.busStop.route.code}: ${student.busStop.name}` },
        after: { busStop: null },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};
