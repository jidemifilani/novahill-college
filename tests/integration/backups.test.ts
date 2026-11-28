import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ForbiddenError } from '@/lib/api/errors';
import { decodeBackup, restoreTables } from '@/lib/backup/engine';
import { db } from '@/lib/db';
import {
  createManualBackup,
  downloadBackup,
  isoWeekKey,
  listBackups,
  runScheduledBackups,
} from '@/server/backup-service';
import { issueResultPin } from '@/server/result-pin-service';
import { uploadStudentPhoto } from '@/server/student-photo-service';

import { createAcademics, createStaff, resetDatabase } from './helpers';

vi.mock('@/lib/mailer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mailer')>()),
  sendMail: async () => undefined,
  sendMailOrThrow: async () => 'log' as const,
}));

const schoolData = async () => {
  const fx = await createAcademics();
  const { actor: exams } = await createStaff('exams_officer');
  const form = new FormData();
  const jpeg = await sharp({
    create: { width: 600, height: 800, channels: 3, background: { r: 90, g: 60, b: 40 } },
  })
    .jpeg()
    .toBuffer();
  form.set('file', new File([new Uint8Array(jpeg)], 'ada.jpg', { type: 'image/jpeg' }));
  await uploadStudentPhoto(exams, fx.ada.id, form);
  await db.scoreEntry.create({
    data: {
      studentId: fx.ada.id,
      subjectId: fx.maths.id,
      termId: fx.term.id,
      classId: fx.jssGold.id,
      ca1: 12,
      ca2: 13,
      exam: 55,
      total: 80,
      grade: 'A1',
    },
  });
  await db.student.update({
    where: { id: fx.ada.id },
    data: { bloodGroup: 'O+', medicalNotes: 'Peanut allergy', leftOn: new Date('2027-07-23') },
  });
  await issueResultPin(exams, { admissionNumber: fx.ada.admissionNumber, termId: fx.term.id });
  // Secrets that must never leave the server.
  await db.setting.create({ data: { key: 'payments.config', value: { paystack: 'sealed' } } });
  await db.setting.create({ data: { key: 'school.profile', value: { schoolName: 'Test' } } });
  const { actor: admin } = await createStaff('super_admin');
  return { ...fx, admin };
};

describe('backups', () => {
  beforeEach(resetDatabase);

  it('backs up everything, leaves secrets out, and restores to an identical database', async () => {
    const fx = await schoolData();
    const backup = await createManualBackup(fx.admin);
    const file = await downloadBackup(fx.admin, backup.id);
    const document = decodeBackup(file.data);

    expect(document.counts.students).toBe(3);
    expect(document.counts.result_pins).toBe(1);
    expect(document.counts.stored_files).toBe(1);
    expect(document.tables).not.toHaveProperty('sessions');
    expect(document.tables).not.toHaveProperty('backups');
    const keys = (document.tables.settings ?? []).map((row) => row.key);
    expect(keys).toContain('school.profile');
    expect(keys).not.toContain('payments.config');
    expect(await db.auditLog.count({ where: { action: 'DOWNLOADED', entityType: 'Backup' } })).toBe(
      1,
    );

    const before = {
      ada: await db.student.findUniqueOrThrow({ where: { id: fx.ada.id } }),
      photo: await db.storedFile.findFirstOrThrow({ where: { ownerType: 'Student' } }),
      pin: await db.resultPin.findFirstOrThrow(),
      users: await db.user.count(),
      permissions: await db.rolePermission.count(),
      history: await db.studentClassHistory.count(),
    };

    // Lose the data, then restore it.
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('TRUNCATE students, users, roles, settings CASCADE');
    });
    expect(await db.student.count()).toBe(0);
    await expect(
      db.$transaction((tx) => restoreTables(tx, document, { wipe: false })),
    ).rejects.toThrow(/not empty/);
    const { restored } = await db.$transaction(
      (tx) => restoreTables(tx, document, { wipe: true }),
      { timeout: 60_000 },
    );
    expect(restored.students).toBe(3);

    expect(await db.student.findUniqueOrThrow({ where: { id: fx.ada.id } })).toEqual(before.ada);
    const photo = await db.storedFile.findFirstOrThrow({ where: { ownerType: 'Student' } });
    expect(Buffer.from(photo.data).equals(Buffer.from(before.photo.data))).toBe(true);
    expect(await db.resultPin.findFirstOrThrow()).toEqual(before.pin);
    expect(await db.user.count()).toBe(before.users);
    expect(await db.rolePermission.count()).toBe(before.permissions);
    expect(await db.studentClassHistory.count()).toBe(before.history);
    expect(await db.setting.count({ where: { key: 'payments.config' } })).toBe(0);
    // The backup list itself survives a restore.
    expect((await listBackups(fx.admin)).map((row) => row.id)).toContain(backup.id);
  });

  it('makes weekly, end-of-term and end-of-session backups once each', async () => {
    await createAcademics();
    // The First term ends on 11 December 2026.
    const afterTerm = new Date('2026-12-12T02:00:00Z');
    const first = await runScheduledBackups(afterTerm);
    expect(first.map((made) => made.kind).sort()).toEqual(['TERMLY', 'WEEKLY']);
    expect(await runScheduledBackups(new Date('2026-12-12T20:00:00Z'))).toEqual([]);

    // The session ends on 23 July 2027.
    const afterSession = await runScheduledBackups(new Date('2027-07-24T02:00:00Z'));
    expect(afterSession.map((made) => made.kind).sort()).toEqual(['SESSION', 'WEEKLY']);
    expect(await db.auditLog.count({ where: { action: 'BACKUP_CREATED' } })).toBe(4);
  });

  it('keeps the last eight weekly backups', async () => {
    await createAcademics();
    const start = new Date('2027-01-04T02:00:00Z');
    const keys = new Set<string>();
    for (let week = 0; week < 10; week += 1) {
      const at = new Date(start.getTime() + week * 7 * 86_400_000);
      keys.add(isoWeekKey(at));
      await runScheduledBackups(at);
    }
    expect(keys.size).toBe(10);
    const weekly = await db.backup.findMany({
      where: { kind: 'WEEKLY' },
      orderBy: { createdAt: 'asc' },
    });
    expect(weekly).toHaveLength(8);
  });

  it('is for administrators only', async () => {
    await createAcademics();
    const { actor: teacher } = await createStaff('teacher');
    await expect(createManualBackup(teacher)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listBackups(teacher)).rejects.toBeInstanceOf(ForbiddenError);
    expect(isoWeekKey(new Date('2026-11-28T10:00:00Z'))).toBe('2026-W48');
    expect(isoWeekKey(new Date('2027-01-01T10:00:00Z'))).toBe('2026-W53');
  });
});
