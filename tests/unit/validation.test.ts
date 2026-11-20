import { describe, expect, it } from 'vitest';

import { formatNaira, nairaToKobo } from '@/lib/money';
import { applicationUpdateSchema, scoreSheetSchema, studentSchema } from '@/lib/validation/admin';
import {
  applicationSchema,
  applicationStatusQuerySchema,
  contactSchema,
} from '@/lib/validation/public';

const validApplication = {
  entryLevel: 'JSS1',
  preferredStream: 'GENERAL',
  firstName: 'Ọlámídé',
  middleName: '',
  lastName: 'Ṣóyínká',
  gender: 'FEMALE',
  dateOfBirth: `${new Date().getUTCFullYear() - 11}-03-14`,
  previousSchool: 'Grace Children School',
  lastClassCompleted: 'Primary 5',
  guardianName: 'Mrs. Bísí Ṣóyínká',
  guardianRelationship: 'Mother',
  guardianPhone: '0803 123 4567',
  guardianEmail: 'Bisi@Example.com',
  address: '5 Admiralty Way, Lekki, Lagos',
  stateOfOrigin: 'Ogun',
  medicalNotes: '',
  howHeard: '',
  consent: true,
  website: '',
};

const fieldsOf = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  result.success ? [] : (result.error?.issues ?? []).map((issue) => issue.path.join('.'));

describe('admission application schema (shared by the form and the API)', () => {
  it('accepts Yoruba, Igbo and Hausa names with diacritics', () => {
    const result = applicationSchema.safeParse(validApplication);
    expect(result.success).toBe(true);
    expect(result.data?.guardianEmail).toBe('bisi@example.com');
    expect(result.data?.middleName).toBeUndefined();
  });

  it('rejects digits and symbols in names', () => {
    expect(
      fieldsOf(applicationSchema.safeParse({ ...validApplication, firstName: 'B0b<script>' })),
    ).toContain('firstName');
  });

  it('requires a senior stream for SSS entry and General for JSS entry', () => {
    expect(
      fieldsOf(applicationSchema.safeParse({ ...validApplication, entryLevel: 'SSS1' })),
    ).toContain('preferredStream');
    expect(
      fieldsOf(applicationSchema.safeParse({ ...validApplication, preferredStream: 'SCIENCE' })),
    ).toContain('preferredStream');
  });

  it('flags an implausible date of birth', () => {
    expect(
      fieldsOf(applicationSchema.safeParse({ ...validApplication, dateOfBirth: '2024-01-01' })),
    ).toContain('dateOfBirth');
  });

  it('requires consent and rejects a filled honeypot', () => {
    expect(
      fieldsOf(applicationSchema.safeParse({ ...validApplication, consent: false })),
    ).toContain('consent');
    expect(
      fieldsOf(applicationSchema.safeParse({ ...validApplication, website: 'http://spam' })),
    ).toContain('website');
  });
});

describe('status lookup and contact schemas', () => {
  it('normalises the reference and email', () => {
    const result = applicationStatusQuerySchema.parse({
      reference: ' nhc-27-00042 ',
      guardianEmail: 'A@B.CO',
    });
    expect(result).toEqual({ reference: 'NHC-27-00042', guardianEmail: 'a@b.co' });
  });

  it('asks for a real message', () => {
    const result = contactSchema.safeParse({
      name: 'Tolu Ade',
      email: 'tolu@example.com',
      topic: 'GENERAL',
      subject: 'Hi',
      body: 'short',
    });
    expect(fieldsOf(result)).toEqual(expect.arrayContaining(['subject', 'body']));
  });
});

describe('admin schemas', () => {
  it('rejects scores above the maximum', () => {
    const result = scoreSheetSchema.safeParse({
      classId: '3f7e3c2a-1b2c-4d5e-8f90-a1b2c3d4e5f6',
      subjectId: '3f7e3c2a-1b2c-4d5e-8f90-a1b2c3d4e5f7',
      termId: '3f7e3c2a-1b2c-4d5e-8f90-a1b2c3d4e5f8',
      rows: [{ studentId: '3f7e3c2a-1b2c-4d5e-8f90-a1b2c3d4e5f9', ca1: 21, ca2: 10, exam: 61 }],
    });
    expect(fieldsOf(result)).toEqual(['rows.0.ca1', 'rows.0.exam']);
  });

  it('needs an assessment date when scheduling the exam', () => {
    expect(
      fieldsOf(applicationUpdateSchema.safeParse({ status: 'EXAM_SCHEDULED', note: '' })),
    ).toContain('examDate');
  });

  it('produces output that is valid input again (forms submit parsed values)', () => {
    const once = studentSchema.parse({
      firstName: 'Ada',
      middleName: '',
      lastName: 'Obi',
      gender: 'FEMALE',
      dateOfBirth: '2013-02-01',
      classId: '',
      status: 'ACTIVE',
      house: '',
      guardianName: 'Mr. Obi',
      guardianPhone: '08031234567',
      guardianEmail: '',
      address: '',
    });
    expect(studentSchema.safeParse(once).success).toBe(true);
    expect(once.classId).toBeNull();
  });
});

describe('naira', () => {
  it('parses what people type into kobo', () => {
    expect(nairaToKobo('85,000')).toBe(8_500_000);
    expect(nairaToKobo('₦1,250.50')).toBe(125_050);
    expect(nairaToKobo('12.345')).toBeNull();
  });

  it('formats with the naira sign', () => {
    expect(formatNaira(48_500_000)).toBe('₦485,000');
  });
});
