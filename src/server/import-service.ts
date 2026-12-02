import 'server-only';

import { z } from 'zod';

import { NotFoundError, ValidationError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { normaliseHeader, parseCsv } from '@/lib/csv-parse';
import { db } from '@/lib/db';
import { SCORE_LIMITS } from '@/lib/grading';
import { studentSchema } from '@/lib/validation/admin';
import { assertCan } from '@/lib/rbac/guard';

import { nextAdmissionNumber } from './counter';
import { getScoreSheet, saveScoreSheet } from './result-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Spreadsheet imports (recommendations 35 and 36). Staff save their sheet as
 * CSV from Excel or Google Sheets. Every row is checked first; nothing is
 * written unless the whole file is clean, so a half-imported register can
 * never happen.
 */

const MAX_ROWS = 500;

// ── Students ────────────────────────────────────────────────────────────────

export const STUDENT_TEMPLATE_HEADERS = [
  'First name',
  'Middle name',
  'Surname',
  'Sex',
  'Date of birth',
  'Class',
  'House',
  'Parent name',
  'Parent phone',
  'Parent email',
  'Address',
];

const COLUMN_ALIASES: Record<string, string[]> = {
  firstName: ['firstname', 'first', 'givenname'],
  middleName: ['middlename', 'othername', 'othernames'],
  lastName: ['surname', 'lastname', 'familyname'],
  gender: ['sex', 'gender'],
  dateOfBirth: ['dateofbirth', 'dob', 'birthdate'],
  className: ['class', 'classname', 'form'],
  house: ['house'],
  guardianName: ['parentname', 'guardianname', 'parent', 'guardian'],
  guardianPhone: ['parentphone', 'guardianphone', 'phone', 'parentmobile'],
  guardianEmail: ['parentemail', 'guardianemail', 'email'],
  address: ['address', 'homeaddress'],
};

/** 14/03/2014, 14-3-2014 and 2014-03-14 all mean 14 March 2014 (day first, as in Nigeria). */
const toIsoDate = (value: string): string => {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(trimmed);
  if (!match) return trimmed;
  return `${match[3]}-${match[2]!.padStart(2, '0')}-${match[1]!.padStart(2, '0')}`;
};

const toGender = (value: string) => {
  const key = value.trim().toLowerCase();
  if (['f', 'female', 'girl'].includes(key)) return 'FEMALE';
  if (['m', 'male', 'boy'].includes(key)) return 'MALE';
  return value;
};

export type StudentImportRow = {
  line: number;
  name: string;
  className: string;
  errors: string[];
};

const readStudentCsv = async (csv: string) => {
  const table = parseCsv(csv);
  if (table.length < 2) {
    throw new ValidationError([{ path: 'csv', message: 'The file has no rows under the header.' }]);
  }
  if (table.length - 1 > MAX_ROWS) {
    throw new ValidationError([
      { path: 'csv', message: `Import at most ${MAX_ROWS} students at a time. Split the file.` },
    ]);
  }
  const headers = table[0]!.map(normaliseHeader);
  const indexOf = Object.fromEntries(
    Object.entries(COLUMN_ALIASES).map(([field, aliases]) => [
      field,
      headers.findIndex((header) => aliases.includes(header)),
    ]),
  );
  const missing = [
    'firstName',
    'lastName',
    'gender',
    'dateOfBirth',
    'guardianName',
    'guardianPhone',
  ].filter((field) => indexOf[field] === -1);
  if (missing.length > 0) {
    throw new ValidationError([
      {
        path: 'csv',
        message: `The header row is missing: ${missing.join(', ')}. Download the template to see the expected columns.`,
      },
    ]);
  }

  const classes = await db.schoolClass.findMany({
    select: { id: true, name: true, capacity: true },
  });
  const classByName = new Map(
    classes.map((item) => [item.name.toLowerCase().replace(/\s+/g, ' '), item]),
  );
  const existing = await db.student.findMany({
    where: { deletedAt: null },
    select: { firstName: true, lastName: true, dateOfBirth: true, admissionNumber: true },
  });
  const known = new Map(
    existing.map((student) => [
      `${student.firstName.toLowerCase()}|${student.lastName.toLowerCase()}|${student.dateOfBirth.toISOString().slice(0, 10)}`,
      student.admissionNumber,
    ]),
  );

  const seen = new Set<string>();
  const cell = (cells: string[], field: string) =>
    indexOf[field]! >= 0 ? (cells[indexOf[field]!] ?? '').trim() : '';
  const rows = table.slice(1).map((cells, offset) => {
    const line = offset + 2;
    const className = cell(cells, 'className');
    const schoolClass = className
      ? classByName.get(className.toLowerCase().replace(/\s+/g, ' '))
      : undefined;
    const errors: string[] = [];
    if (className && !schoolClass) errors.push(`There is no class called "${className}".`);
    const parsed = studentSchema.safeParse({
      firstName: cell(cells, 'firstName'),
      middleName: cell(cells, 'middleName'),
      lastName: cell(cells, 'lastName'),
      gender: toGender(cell(cells, 'gender')),
      dateOfBirth: toIsoDate(cell(cells, 'dateOfBirth')),
      classId: schoolClass?.id ?? '',
      status: 'ACTIVE',
      house: cell(cells, 'house'),
      guardianName: cell(cells, 'guardianName'),
      guardianPhone: cell(cells, 'guardianPhone'),
      guardianEmail: cell(cells, 'guardianEmail'),
      address: cell(cells, 'address'),
    });
    if (!parsed.success) errors.push(...parsed.error.issues.map((issue) => issue.message));
    const data = parsed.success ? parsed.data : null;
    if (data) {
      const key = `${data.firstName.toLowerCase()}|${data.lastName.toLowerCase()}|${data.dateOfBirth}`;
      if (known.has(key)) errors.push(`Already on the register as ${known.get(key)}.`);
      if (seen.has(key)) errors.push('This student appears twice in the file.');
      seen.add(key);
    }
    return {
      line,
      name: `${cell(cells, 'firstName')} ${cell(cells, 'lastName')}`.trim() || '(no name)',
      className: schoolClass?.name ?? (className || 'No class'),
      errors,
      data,
    };
  });

  // Class capacity, counting everyone already there.
  const counts = await db.student.groupBy({
    by: ['classId'],
    where: { deletedAt: null, status: 'ACTIVE', classId: { not: null } },
    _count: { _all: true },
  });
  const occupancy = new Map(counts.map((entry) => [entry.classId, entry._count._all]));
  for (const row of rows) {
    if (!row.data?.classId || row.errors.length > 0) continue;
    const schoolClass = classes.find((item) => item.id === row.data!.classId)!;
    const next = (occupancy.get(schoolClass.id) ?? 0) + 1;
    occupancy.set(schoolClass.id, next);
    if (next > schoolClass.capacity) {
      row.errors.push(`${schoolClass.name} would be over its capacity of ${schoolClass.capacity}.`);
    }
  }
  return rows;
};

const csvInput = z.object({ csv: z.string().min(1, 'Choose a CSV file.').max(2_000_000) });

export const previewStudentImport = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'student.create');
  const { csv } = parseWith(csvInput, input);
  const rows = await readStudentCsv(csv);
  return {
    rows: rows.map(({ line, name, className, errors }): StudentImportRow => ({
      line,
      name,
      className,
      errors,
    })),
    valid: rows.filter((row) => row.errors.length === 0).length,
    invalid: rows.filter((row) => row.errors.length > 0).length,
  };
};

export const importStudents = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'student.create');
  const { csv } = parseWith(csvInput, input);
  const rows = await readStudentCsv(csv);
  const bad = rows.filter((row) => row.errors.length > 0);
  if (bad.length > 0) {
    throw new ValidationError(
      bad.slice(0, 20).map((row) => ({ path: `line ${row.line}`, message: row.errors.join(' ') })),
      `${bad.length} row(s) need fixing. Nothing was imported.`,
    );
  }
  const year = new Date().getUTCFullYear();
  const created = await db.$transaction(
    async (tx) => {
      const numbers: string[] = [];
      for (const row of rows) {
        const data = row.data!;
        const admissionNumber = await nextAdmissionNumber(tx, year);
        await tx.student.create({
          data: {
            admissionNumber,
            firstName: data.firstName,
            middleName: data.middleName ?? null,
            lastName: data.lastName,
            gender: data.gender,
            dateOfBirth: new Date(`${data.dateOfBirth}T00:00:00Z`),
            classId: data.classId,
            status: 'ACTIVE',
            house: data.house ?? null,
            guardianName: data.guardianName,
            guardianPhone: data.guardianPhone,
            guardianEmail: data.guardianEmail ?? null,
            address: data.address ?? null,
            // Portal passwords are issued later from the student page.
            passwordHash: null,
            mustChangePassword: true,
          },
        });
        numbers.push(admissionNumber);
      }
      await recordAudit(
        {
          actor: auditActorFor(actor),
          action: 'IMPORTED',
          entityType: 'Student',
          entityLabel: `${numbers.length} students`,
          after: { first: numbers[0], last: numbers.at(-1), count: numbers.length },
          ...auditContextFor(actor),
        },
        tx,
      );
      return numbers;
    },
    { timeout: 120_000 },
  );
  return { imported: created.length, first: created[0], last: created.at(-1) };
};

// ── Scores ──────────────────────────────────────────────────────────────────

const scoreImportInput = z.object({
  classId: z.uuid(),
  subjectId: z.uuid(),
  termId: z.uuid(),
  csv: z.string().min(1, 'Choose a CSV file.').max(500_000),
});

const readScore = (raw: string | undefined, max: number, label: string, line: number) => {
  const value = (raw ?? '').trim();
  if (value === '') return { value: null as number | null };
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0 || number > max) {
    return {
      error: `Line ${line}: ${label} must be a whole number from 0 to ${max} (found "${value}").`,
    };
  }
  return { value: number };
};

/** Reads a filled-in score template and saves it through the normal score sheet rules. */
export const importScores = async (actor: ServiceActor, input: unknown) => {
  const data = parseWith(scoreImportInput, input);
  // Checks permission (assigned teacher or result.enter_any) and the publication lock.
  const sheet = await getScoreSheet(actor, data);
  if (!sheet.canEdit) {
    throw new ValidationError([
      {
        path: 'csv',
        message: sheet.published
          ? 'These results are published and locked.'
          : 'You can only upload scores for the subjects and classes you teach.',
      },
    ]);
  }
  const byNumber = new Map(sheet.rows.map((row) => [row.admissionNumber.toUpperCase(), row]));
  const table = parseCsv(data.csv);
  const headers = (table[0] ?? []).map(normaliseHeader);
  const column = (prefixes: string[]) =>
    headers.findIndex((header) => prefixes.some((prefix) => header.startsWith(prefix)));
  const columns = {
    admission: column(['admission']),
    ca1: column(['test1', 'ca1', 'firsttest']),
    ca2: column(['test2', 'ca2', 'secondtest']),
    exam: column(['exam']),
  };
  if (Object.values(columns).some((index) => index === -1)) {
    throw new ValidationError([
      {
        path: 'csv',
        message:
          'Use the downloaded template: it needs Admission number, Test 1, Test 2 and Exam columns.',
      },
    ]);
  }

  const errors: string[] = [];
  const rows: { studentId: string; ca1: number | null; ca2: number | null; exam: number | null }[] =
    [];
  table.slice(1).forEach((cells, offset) => {
    const line = offset + 2;
    const number = (cells[columns.admission] ?? '').trim().toUpperCase();
    if (!number) return;
    const student = byNumber.get(number);
    if (!student) {
      errors.push(`Line ${line}: ${number} is not in ${sheet.className}.`);
      return;
    }
    const ca1 = readScore(cells[columns.ca1], SCORE_LIMITS.ca1, 'Test 1', line);
    const ca2 = readScore(cells[columns.ca2], SCORE_LIMITS.ca2, 'Test 2', line);
    const exam = readScore(cells[columns.exam], SCORE_LIMITS.exam, 'Exam', line);
    for (const result of [ca1, ca2, exam])
      if ('error' in result && result.error) errors.push(result.error);
    if ('value' in ca1 && 'value' in ca2 && 'value' in exam) {
      // A blank changes nothing (see saveScoreSheet).
      rows.push({
        studentId: student.studentId,
        ca1: ca1.value!,
        ca2: ca2.value!,
        exam: exam.value!,
      });
    }
  });
  if (errors.length > 0) {
    throw new ValidationError(
      errors.slice(0, 20).map((message) => ({ path: 'csv', message })),
      `${errors.length} problem(s) in the file. Nothing was saved.`,
    );
  }
  if (rows.length === 0)
    throw new ValidationError([{ path: 'csv', message: 'The file has no score rows.' }]);
  await saveScoreSheet(actor, {
    classId: data.classId,
    subjectId: data.subjectId,
    termId: data.termId,
    rows,
  });
  return { saved: rows.length };
};

/** The template: one row per student, with any scores already entered. */
export const scoreTemplate = async (
  actor: ServiceActor,
  params: { classId: string; subjectId: string; termId: string },
) => {
  const sheet = await getScoreSheet(actor, params);
  if (!sheet) throw new NotFoundError('Score sheet');
  return {
    fileName: `${sheet.className}-${sheet.subjectName}`.replace(/[^\w-]+/g, '-').toLowerCase(),
    headers: [
      'Admission number',
      'Name',
      `Test 1 (${SCORE_LIMITS.ca1})`,
      `Test 2 (${SCORE_LIMITS.ca2})`,
      `Exam (${SCORE_LIMITS.exam})`,
    ],
    rows: sheet.rows.map((row) => [
      row.admissionNumber,
      row.name,
      row.ca1 ?? '',
      row.ca2 ?? '',
      row.exam ?? '',
    ]),
  };
};
