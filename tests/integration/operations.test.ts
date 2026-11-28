import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  ConflictError,
  ForbiddenError,
  PreconditionFailedError,
  ValidationError,
} from '@/lib/api/errors';
import type { CurrentGuardian, CurrentStudent } from '@/lib/auth/current-user';
import { db } from '@/lib/db';
import {
  clubsForStudent,
  getClubForStaff,
  joinClub,
  leaveClub,
  saveClub,
} from '@/server/club-service';
import {
  addPickupByParent,
  addPickupByStaff,
  listPickupForParent,
  pickupListForStaff,
  revokePickupByParent,
} from '@/server/pickup-service';
import {
  assignRider,
  busForStudent,
  getRouteForStaff,
  listPublicRoutes,
  saveRoute,
} from '@/server/transport-service';

import { createAcademics, createStaff, resetDatabase } from './helpers';

const route = (overrides: Record<string, unknown> = {}) => ({
  code: 'r1',
  name: 'Lekki to Ajah',
  description: '',
  morningDeparts: '06:30',
  afternoonDeparts: '14:15',
  feePerTermNaira: 85_000,
  seats: 2,
  driverName: 'Mr Eze',
  driverPhone: '0803 000 0001',
  isActive: true,
  stops: [
    { name: 'Ajah', landmark: '', pickupTime: '06:30', dropoffTime: '15:20' },
    { name: 'Lekki Phase 1', landmark: 'Gate', pickupTime: '06:50', dropoffTime: '15:00' },
  ],
  ...overrides,
});

describe('school bus', () => {
  beforeEach(resetDatabase);

  it('publishes routes without driver details and fills seats up to the limit', async () => {
    const fx = await createAcademics();
    const { actor } = await createStaff('bursar');
    const saved = await saveRoute(actor, null, route());
    expect(saved.code).toBe('R1');
    const [published] = await listPublicRoutes();
    expect(published?.stops.map((stop) => stop.name)).toEqual(['Ajah', 'Lekki Phase 1']);
    expect(published).not.toHaveProperty('driverPhone');

    const full = await getRouteForStaff(actor, saved.id);
    const [ajah, lekki] = full.stops;
    await assignRider(actor, saved.id, {
      admissionNumber: fx.ada.admissionNumber,
      stopId: ajah?.id,
    });
    await assignRider(actor, saved.id, {
      admissionNumber: fx.bola.admissionNumber,
      stopId: lekki?.id,
    });
    await expect(
      assignRider(actor, saved.id, { admissionNumber: fx.chidi.admissionNumber, stopId: ajah?.id }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect((await busForStudent(fx.ada.id))?.name).toBe('Ajah');

    // Moving a rider to another stop on the same bus does not need a free seat.
    await assignRider(actor, saved.id, {
      admissionNumber: fx.ada.admissionNumber,
      stopId: lekki?.id,
    });

    // Removing a stop takes its riders off the bus; a stop from another route is refused.
    await saveRoute(
      actor,
      saved.id,
      route({
        stops: [
          { id: ajah?.id, name: 'Ajah', landmark: '', pickupTime: '06:30', dropoffTime: '15:20' },
        ],
      }),
    );
    expect(await busForStudent(fx.bola.id)).toBeNull();
    const other = await saveRoute(actor, null, route({ code: 'R2', name: 'Ikoyi' }));
    const otherStop = (await getRouteForStaff(actor, other.id)).stops[0];
    await expect(
      assignRider(actor, saved.id, {
        admissionNumber: fx.chidi.admissionNumber,
        stopId: otherStop?.id,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    const { actor: teacher } = await createStaff('teacher');
    await expect(saveRoute(teacher, null, route({ code: 'R9' }))).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });
});

const parentOf = async (studentId: string): Promise<CurrentGuardian> => {
  const guardian = await db.guardian.create({
    data: {
      email: 'mum@example.com',
      firstName: 'Mum',
      lastName: 'Test',
      status: 'ACTIVE',
      phone: '08030000009',
    },
  });
  await db.guardianStudent.create({
    data: { guardianId: guardian.id, studentId, relationship: 'Mother' },
  });
  return {
    id: guardian.id,
    email: guardian.email,
    firstName: 'Mum',
    lastName: 'Test',
    fullName: 'Mum Test',
    phone: '08030000009',
    preferredChannel: 'EMAIL',
    sessionId: 'test',
    childIds: [studentId],
  };
};

const contactForm = async (name: string, withPhoto = false, validUntil = '') => {
  const form = new FormData();
  form.set('fullName', name);
  form.set('relationship', 'Aunt');
  form.set('phone', '0803 222 3333');
  form.set('idNote', '');
  form.set('validUntil', validUntil);
  if (withPhoto) {
    const jpeg = await sharp({
      create: { width: 500, height: 700, channels: 3, background: { r: 1, g: 2, b: 3 } },
    })
      .jpeg()
      .toBuffer();
    form.set('photo', new File([new Uint8Array(jpeg)], 'aunt.jpg', { type: 'image/jpeg' }));
  }
  return form;
};

describe('pickup authorisations', () => {
  beforeEach(resetDatabase);

  it('lets parents manage the list and gate staff check it, with every check logged', async () => {
    const fx = await createAcademics();
    const parent = await parentOf(fx.ada.id);
    await addPickupByParent(parent, fx.ada.id, await contactForm('Mrs Funmi Adeyemi', true));
    await expect(
      addPickupByParent(
        parent,
        fx.ada.id,
        await contactForm('Holiday helper', false, '2020-01-01'),
      ),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      addPickupByParent(parent, fx.bola.id, await contactForm('Stranger')),
    ).rejects.toBeInstanceOf(ForbiddenError);
    const mine = await listPickupForParent(parent, fx.ada.id);
    expect(mine).toHaveLength(1);
    const photo = await db.storedFile.findUniqueOrThrow({
      where: { id: mine[0]?.photoFileId ?? '' },
    });
    expect(photo).toMatchObject({
      isPublic: false,
      ownerType: 'PickupContact',
      contentType: 'image/webp',
    });

    const { actor: gate } = await createStaff('gate_security');
    const list = await pickupListForStaff(gate, fx.ada.id);
    expect(list.contacts.map((contact) => contact.fullName)).toEqual(['Mrs Funmi Adeyemi']);
    expect(list.contacts[0]?.photoUrl).toContain('/api/admin/files/');
    expect(list.parents.map((p) => p.name)).toContain('Mum Test');
    expect(await db.auditLog.count({ where: { action: 'VIEWED', entityType: 'PickupList' } })).toBe(
      1,
    );
    // The gate role checks; it cannot change the list.
    await expect(
      addPickupByStaff(gate, fx.ada.id, await contactForm('Someone')),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await revokePickupByParent(parent, mine[0]?.id ?? '');
    expect((await pickupListForStaff(gate, fx.ada.id)).contacts).toHaveLength(0);
    expect(await db.storedFile.count({ where: { ownerType: 'PickupContact' } })).toBe(0);
  });

  it('caps the list at six and drops people whose end date has passed', async () => {
    const fx = await createAcademics();
    const parent = await parentOf(fx.ada.id);
    for (let n = 1; n <= 6; n += 1) {
      await addPickupByParent(parent, fx.ada.id, await contactForm(`Helper number ${n}`));
    }
    await expect(
      addPickupByParent(parent, fx.ada.id, await contactForm('Seventh helper')),
    ).rejects.toBeInstanceOf(PreconditionFailedError);
    await db.pickupContact.updateMany({
      where: { fullName: 'Helper number 1' },
      data: { validUntil: new Date('2020-01-01') },
    });
    const { actor: teacher } = await createStaff('teacher');
    expect((await pickupListForStaff(teacher, fx.ada.id)).contacts).toHaveLength(5);
  });
});

const asStudent = (student: {
  id: string;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  classId: string | null;
}): CurrentStudent => ({
  id: student.id,
  admissionNumber: student.admissionNumber,
  firstName: student.firstName,
  lastName: student.lastName,
  fullName: `${student.firstName} ${student.lastName}`,
  classId: student.classId,
  className: null,
  mustChangePassword: false,
  sessionId: 'test',
});

const club = (name: string, overrides: Record<string, unknown> = {}) => ({
  name,
  description: 'A club where students meet every week to learn together.',
  meetingDay: 'Thursday',
  meetingTime: '2:30 to 3:30 pm',
  venue: '',
  patronName: '',
  levels: [],
  capacity: null,
  isOpen: true,
  isActive: true,
  ...overrides,
});

describe('clubs', () => {
  beforeEach(resetDatabase);

  it('lets students join eligible, open clubs, up to three, within capacity', async () => {
    const fx = await createAcademics();
    const { actor } = await createStaff('exams_officer');
    const debate = await saveClub(actor, null, club('Debate Society', { capacity: 1 }));
    const seniors = await saveClub(
      actor,
      null,
      club('Senior Science', { levels: ['SSS1', 'SSS2'] }),
    );
    const closed = await saveClub(actor, null, club('Closed Club', { isOpen: false }));
    const extra = await Promise.all(
      ['Chess', 'Drama', 'Coding'].map((name) => saveClub(actor, null, club(`${name} Club`))),
    );

    const ada = asStudent(fx.ada);
    const visible = await clubsForStudent(ada);
    expect(visible.clubs.map((row) => row.name)).not.toContain('Senior Science');

    await joinClub(ada, debate.id);
    await expect(joinClub(asStudent(fx.bola), debate.id)).rejects.toBeInstanceOf(ConflictError);
    await expect(joinClub(ada, seniors.id)).rejects.toBeInstanceOf(PreconditionFailedError);
    await expect(joinClub(ada, closed.id)).rejects.toBeInstanceOf(PreconditionFailedError);
    await joinClub(ada, extra[0]?.id ?? '');
    await joinClub(ada, extra[1]?.id ?? '');
    await expect(joinClub(ada, extra[2]?.id ?? '')).rejects.toBeInstanceOf(PreconditionFailedError);

    await leaveClub(ada, debate.id);
    await joinClub(asStudent(fx.bola), debate.id);
    expect((await getClubForStaff(actor, debate.id)).memberships).toHaveLength(1);
    expect(await db.auditLog.count({ where: { action: { in: ['JOINED', 'LEFT'] } } })).toBe(5);

    const { actor: teacher } = await createStaff('teacher');
    await expect(saveClub(teacher, null, club('Nope Club'))).rejects.toBeInstanceOf(ForbiddenError);
  });
});
