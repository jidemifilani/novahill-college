import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AppError,
  ConflictError,
  PreconditionFailedError,
  ValidationError,
} from '@/lib/api/errors';
import { db } from '@/lib/db';
import { importScores, importStudents, previewStudentImport } from '@/server/import-service';
import { revertPromotion, runPromotion } from '@/server/promotion-service';
import {
  getReportExtras,
  saveRemarksSheet,
  verificationCode,
  verifyReportCard,
} from '@/server/report-service';
import { setPublication } from '@/server/result-service';

import { createAcademics, createStaff, resetDatabase } from './helpers';

vi.mock('@/lib/mailer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mailer')>()),
  sendMail: async () => undefined,
}));

describe('report-card remarks and verification (recommendations 31 to 33)', () => {
  beforeEach(resetDatabase);

  it('lets the form teacher write their own class only, and locks after publication', async () => {
    const { user: teacher, actor } = await createStaff('teacher');
    const { term, jssGold, jssBlue, ada } = await createAcademics();
    await db.schoolClass.update({ where: { id: jssGold.id }, data: { formTeacherId: teacher.id } });

    await saveRemarksSheet(actor, {
      classId: jssGold.id,
      termId: term.id,
      rows: [
        {
          studentId: ada.id,
          teacherRemark: 'A focused term.',
          principalRemark: 'Ignored: teachers cannot write this.',
          ratings: { punctuality: 5, neatness: 4, invented: 3 },
          daysOpened: 60,
          daysPresent: 58,
        },
      ],
    });
    const report = await db.termReport.findUniqueOrThrow({
      where: { studentId_termId: { studentId: ada.id, termId: term.id } },
    });
    expect(report.teacherRemark).toBe('A focused term.');
    expect(report.principalRemark).toBeNull();
    expect(report.ratings).toEqual({ punctuality: 5, neatness: 4 });

    await expect(
      saveRemarksSheet(actor, {
        classId: jssBlue.id,
        termId: term.id,
        rows: [{ studentId: ada.id }],
      }),
    ).rejects.toBeInstanceOf(AppError);

    await expect(
      saveRemarksSheet(actor, {
        classId: jssGold.id,
        termId: term.id,
        rows: [{ studentId: ada.id, daysOpened: 10, daysPresent: 12 }],
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    const { actor: exams } = await createStaff('exams_officer');
    await setPublication(exams, { classId: jssGold.id, termId: term.id, published: true });
    await expect(
      saveRemarksSheet(actor, {
        classId: jssGold.id,
        termId: term.id,
        rows: [{ studentId: ada.id }],
      }),
    ).rejects.toBeInstanceOf(PreconditionFailedError);
  });

  it('verifies a published card from its QR code and refuses a forged one', async () => {
    const { actor } = await createStaff('exams_officer');
    const { term, jssGold, ada, maths } = await createAcademics();
    await db.scoreEntry.create({
      data: {
        studentId: ada.id,
        subjectId: maths.id,
        termId: term.id,
        classId: jssGold.id,
        ca1: 15,
        ca2: 16,
        exam: 50,
        total: 81,
        grade: 'A1',
      },
    });
    const code = verificationCode(ada.id, term.id);
    expect(await verifyReportCard(term.id, ada.id, code)).toBeNull(); // not published yet
    await setPublication(actor, { classId: jssGold.id, termId: term.id, published: true });
    const result = await verifyReportCard(term.id, ada.id, code);
    expect(result?.admissionNumber).toBe(ada.admissionNumber);
    expect(await verifyReportCard(term.id, ada.id, '0'.repeat(20))).toBeNull();

    const extras = await getReportExtras(ada.id, term.id);
    expect(extras.verification.url).toContain(`/verify/report/${term.id}/${ada.id}/${code}`);
    expect(extras.verification.qrDataUri).toMatch(/^data:image\/svg\+xml;base64,/);
  });
});

describe('end-of-session promotion (recommendation 34)', () => {
  beforeEach(resetDatabase);

  it('moves a class up, holds back repeaters, refuses a second run and can be undone', async () => {
    const { actor } = await createStaff('exams_officer');
    const { jssGold, ada, bola } = await createAcademics();
    const jss2 = await db.schoolClass.create({
      data: { level: 'JSS2', arm: 'Gold', name: 'JSS 2 Gold', capacity: 30 },
    });
    const result = await runPromotion(actor, {
      label: 'End of 2026/2027',
      mappings: [{ classId: jssGold.id, target: jss2.id }],
      repeaters: [bola.id],
    });
    expect(result).toMatchObject({ promoted: 1, graduated: 0, heldBack: 1 });
    expect((await db.student.findUniqueOrThrow({ where: { id: ada.id } })).classId).toBe(jss2.id);
    expect((await db.student.findUniqueOrThrow({ where: { id: bola.id } })).classId).toBe(
      jssGold.id,
    );

    await expect(
      runPromotion(actor, {
        label: 'End of 2026/2027',
        mappings: [{ classId: jssGold.id, target: jss2.id }],
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    const undone = await revertPromotion(actor, result.batchId);
    expect(undone).toEqual({ restored: 1, skipped: 0 });
    expect((await db.student.findUniqueOrThrow({ where: { id: ada.id } })).classId).toBe(
      jssGold.id,
    );
  });

  it('is limited to staff who may promote', async () => {
    const { actor } = await createStaff('teacher');
    const { jssGold } = await createAcademics();
    await expect(
      runPromotion(actor, {
        label: 'x-run',
        mappings: [{ classId: jssGold.id, target: 'GRADUATE' }],
      }),
    ).rejects.toBeInstanceOf(AppError);
  });
});

describe('spreadsheet imports (recommendations 35 and 36)', () => {
  beforeEach(resetDatabase);

  const header =
    'First name,Middle name,Surname,Sex,Date of birth,Class,House,Parent name,Parent phone,Parent email,Address';

  it('checks every row and imports only a clean file', async () => {
    const { actor } = await createStaff('exams_officer');
    await createAcademics();
    const bad = [
      header,
      'Tobi,,Ade,M,14/03/2015,JSS 1 Gold,,Mr Ade,0803 111 2222,,',
      'Ada,,Test,F,2015-01-01,JSS 1 Gold,,Parent,08030000000,,', // already on the register
      'Kemi,,Ola,F,31/02/2015,JSS 9 Red,,Mrs Ola,0803 222 3333,,',
    ].join('\n');
    const preview = await previewStudentImport(actor, { csv: bad });
    expect(preview.valid).toBe(1);
    expect(preview.invalid).toBe(2);
    expect(preview.rows.find((row) => row.line === 3)?.errors.join(' ')).toMatch(
      /Already on the register/,
    );
    expect(preview.rows.find((row) => row.line === 4)?.errors.join(' ')).toMatch(/no class called/);
    await expect(importStudents(actor, { csv: bad })).rejects.toBeInstanceOf(ValidationError);

    const before = await db.student.count();
    const good = [
      header,
      '"Ọlámídé",,"Ṣóyínká",F,14/03/2015,JSS 1 Blue,Amber,"Mrs. Bísí Ṣóyínká",0803 111 2222,bisi@example.com,"5 Admiralty Way, Lekki"',
    ].join('\r\n');
    const result = await importStudents(actor, { csv: `﻿${good}` });
    expect(result.imported).toBe(1);
    expect(await db.student.count()).toBe(before + 1);
    const created = await db.student.findFirstOrThrow({ where: { lastName: 'Ṣóyínká' } });
    expect(created.address).toBe('5 Admiralty Way, Lekki');
    expect(created.passwordHash).toBeNull();
  });

  it('saves uploaded scores through the score-sheet rules', async () => {
    const { actor } = await createStaff('exams_officer');
    const { term, jssGold, maths, ada, bola } = await createAcademics();
    const csv = [
      'Admission number,Name,Test 1 (20),Test 2 (20),Exam (60)',
      `${ada.admissionNumber},"Test, Ada",15,16,50`,
      `${bola.admissionNumber},"Test, Bola",12,,`,
    ].join('\n');
    const result = await importScores(actor, {
      classId: jssGold.id,
      subjectId: maths.id,
      termId: term.id,
      csv,
    });
    expect(result.saved).toBe(2);
    const adaScore = await db.scoreEntry.findFirstOrThrow({ where: { studentId: ada.id } });
    expect(adaScore.total).toBe(81);

    const wrong = csv.replace(',50', ',75');
    await expect(
      importScores(actor, {
        classId: jssGold.id,
        subjectId: maths.id,
        termId: term.id,
        csv: wrong,
      }),
    ).rejects.toThrow(/problem/);
  });
});
