import { randomUUID } from 'node:crypto';

import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';

import { ForbiddenError, ValidationError } from '@/lib/api/errors';
import { db } from '@/lib/db';
import { syncAllClassHistory } from '@/server/class-history-service';
import { exportRecords, getStudentRecord, idCardsFor, listRecords } from '@/server/records-service';
import {
  getStudentPhoto,
  photoFromApplication,
  removeStudentPhoto,
  uploadStudentPhoto,
} from '@/server/student-photo-service';
import { archiveStudent, createStudent, updateStudent } from '@/server/student-service';

import { createAcademics, createStaff, resetDatabase } from './helpers';

const jpeg = (width = 1200, height = 900) =>
  sharp({ create: { width, height, channels: 3, background: { r: 140, g: 90, b: 60 } } })
    .jpeg()
    .toBuffer();

const photoForm = async () => {
  const form = new FormData();
  form.set(
    'file',
    new File([new Uint8Array(await jpeg())], 'passport.jpg', { type: 'image/jpeg' }),
  );
  return form;
};

const studentInput = (classId: string) => ({
  firstName: 'Ngozi',
  middleName: '',
  lastName: 'Okafor',
  gender: 'FEMALE',
  dateOfBirth: '2013-04-02',
  classId,
  status: 'ACTIVE',
  house: 'Jade',
  guardianName: 'Mrs Okafor',
  guardianPhone: '0803 111 2222',
  guardianEmail: 'okafor@example.com',
  address: '3 Palm Avenue, Enugu',
  stateOfOrigin: 'Anambra',
  lga: 'Nnewi North',
  religion: 'Christianity',
  bloodGroup: 'O+',
  genotype: 'AA',
  previousSchool: 'Bright Stars Primary',
  medicalNotes: 'Asthma: inhaler in her bag',
  leftOn: '',
  leavingNote: '',
});

describe('student records', () => {
  beforeEach(resetDatabase);

  it('keeps the record details and keeps health notes out of the audit trail', async () => {
    const fx = await createAcademics();
    const { actor } = await createStaff('exams_officer');
    const created = await createStudent(actor, studentInput(fx.jssGold.id));
    const student = await db.student.findUniqueOrThrow({ where: { id: created.id } });
    expect(student).toMatchObject({
      stateOfOrigin: 'Anambra',
      lga: 'Nnewi North',
      bloodGroup: 'O+',
      genotype: 'AA',
      medicalNotes: 'Asthma: inhaler in her bag',
    });
    const audit = await db.auditLog.findFirstOrThrow({ where: { entityId: created.id } });
    expect(JSON.stringify(audit.after)).not.toContain('Asthma');
    expect(JSON.stringify(audit.after)).toContain('Anambra');

    // The class record starts at once for the current session.
    const history = await db.studentClassHistory.findMany({ where: { studentId: created.id } });
    expect(history).toMatchObject([{ sessionId: fx.session.id, classLabel: 'JSS 1 Gold' }]);

    await expect(
      createStudent(actor, { ...studentInput(fx.jssGold.id), bloodGroup: 'Q+' }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('stamps the leaving date when a student graduates and keeps them in the archive', async () => {
    const fx = await createAcademics();
    const { actor } = await createStaff('exams_officer');
    const { id } = await createStudent(actor, studentInput(fx.jssGold.id));
    await updateStudent(actor, id, {
      ...studentInput(fx.jssGold.id),
      status: 'GRADUATED',
      leavingNote: 'Completed JSS 3',
    });
    const left = await db.student.findUniqueOrThrow({ where: { id } });
    expect(left.leftOn?.toISOString().slice(0, 10)).toBe(new Date().toISOString().slice(0, 10));
    expect(
      (await db.studentClassHistory.findFirstOrThrow({ where: { studentId: id } })).status,
    ).toBe('GRADUATED');

    const { actor: principal } = await createStaff('principal');
    await archiveStudent(principal, id);
    const lookup = (show: 'current' | 'left' | 'archived' | 'all') =>
      listRecords(actor, { q: 'Okafor', show, page: 1, pageSize: 10 });
    expect((await lookup('current')).total).toBe(0);
    expect((await lookup('archived')).items[0]).toMatchObject({
      archived: true,
      status: 'GRADUATED',
    });
    expect((await lookup('all')).total).toBe(1);
    // The full sheet still opens for an archived student.
    const record = await getStudentRecord(actor, id);
    expect(record).toMatchObject({ leavingNote: 'Completed JSS 3', bloodGroup: 'O+' });
    expect(record).not.toHaveProperty('passwordHash');
  });

  it('records the class a student sat each session in, even after they move up', async () => {
    const fx = await createAcademics();
    const { actor } = await createStaff('exams_officer');
    const past = await db.academicSession.create({
      data: {
        name: '2025/2026',
        startsOn: new Date('2025-09-15'),
        endsOn: new Date('2026-07-20'),
      },
    });
    const pastTerm = await db.term.create({
      data: {
        sessionId: past.id,
        name: 'THIRD',
        startsOn: new Date('2026-04-20'),
        endsOn: new Date('2026-07-20'),
      },
    });
    // Ada sat last session's exams in JSS 1 Blue; she is in JSS 1 Gold now.
    await db.scoreEntry.create({
      data: {
        studentId: fx.ada.id,
        subjectId: fx.maths.id,
        termId: pastTerm.id,
        classId: fx.jssBlue.id,
        ca1: 10,
        ca2: 10,
        exam: 40,
        total: 60,
        grade: 'B3',
      },
    });
    const first = await syncAllClassHistory();
    expect(first.created).toBe(4);
    const rows = await db.studentClassHistory.findMany({
      where: { studentId: fx.ada.id },
      orderBy: { session: { startsOn: 'asc' } },
      select: { classLabel: true },
    });
    expect(rows.map((row) => row.classLabel)).toEqual(['JSS 1 Blue', 'JSS 1 Gold']);
    // Running again changes nothing.
    expect(await syncAllClassHistory()).toEqual({ created: 0, updated: 0 });

    // The archive finds her by session and class.
    const inBlue = await listRecords(actor, {
      sessionId: past.id,
      classLabel: 'JSS 1 Blue',
      page: 1,
      pageSize: 10,
    });
    expect(inBlue.items.map((item) => item.admissionNumber)).toEqual([fx.ada.admissionNumber]);
    expect(inBlue.items[0]).toMatchObject({
      classInSession: 'JSS 1 Blue',
      firstSession: '2025/2026',
    });

    const record = await getStudentRecord(actor, fx.ada.id);
    expect(record.results).toMatchObject([{ className: 'JSS 1 Blue', average: 60, subjects: 1 }]);
  });

  it('stores passport photos privately, cropped, for staff who may edit records', async () => {
    const fx = await createAcademics();
    const { actor } = await createStaff('exams_officer');
    const { fileId } = await uploadStudentPhoto(actor, fx.ada.id, await photoForm());
    const file = await db.storedFile.findUniqueOrThrow({ where: { id: fileId } });
    expect(file).toMatchObject({
      isPublic: false,
      contentType: 'image/webp',
      ownerType: 'Student',
    });
    const meta = await sharp(file.data).metadata();
    expect([meta.width, meta.height]).toEqual([600, 800]);
    expect((await getStudentPhoto(actor, fx.ada.id)).sizeBytes).toBe(file.sizeBytes);

    // A replacement removes the old file.
    const second = await uploadStudentPhoto(actor, fx.ada.id, await photoForm());
    expect(await db.storedFile.count({ where: { id: fileId } })).toBe(0);
    expect((await idCardsFor(actor, { studentId: fx.ada.id })).cards[0]?.photoUrl).toContain(
      second.fileId.slice(0, 8),
    );

    const { actor: teacher } = await createStaff('teacher');
    await expect(uploadStudentPhoto(teacher, fx.ada.id, await photoForm())).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await removeStudentPhoto(actor, fx.ada.id);
    expect(
      (await db.student.findUniqueOrThrow({ where: { id: fx.ada.id } })).photoFileId,
    ).toBeNull();
    expect(await db.auditLog.count({ where: { entityType: 'StudentPhoto' } })).toBe(3);
  });

  it('takes the passport photo from the application at enrolment', async () => {
    const fx = await createAcademics();
    const applicationId = randomUUID();
    await db.storedFile.create({
      data: {
        ownerType: 'Application',
        ownerId: applicationId,
        purpose: 'passport_photo',
        fileName: 'me.jpg',
        contentType: 'image/jpeg',
        sizeBytes: 1,
        sha256: 'x',
        data: new Uint8Array(await jpeg(800, 1000)),
      },
    });
    await db.$transaction((tx) => photoFromApplication(tx, fx.bola.id, applicationId));
    const student = await db.student.findUniqueOrThrow({ where: { id: fx.bola.id } });
    expect(student.photoFileId).not.toBeNull();
  });

  it('exports the archive only with the export permission, and logs it', async () => {
    await createAcademics();
    const { actor } = await createStaff('exams_officer');
    const rows = await exportRecords(actor, { show: 'all' });
    expect(rows).toHaveLength(3);
    expect(rows[0]).not.toHaveProperty('medicalNotes');
    expect(
      await db.auditLog.count({ where: { entityType: 'StudentRecord', action: 'EXPORTED' } }),
    ).toBe(1);

    const { actor: teacher } = await createStaff('teacher');
    await expect(exportRecords(teacher, { show: 'all' })).rejects.toBeInstanceOf(ForbiddenError);
  });
});
