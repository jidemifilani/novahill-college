import 'server-only';

import type { DbClient } from '@/lib/db';

/**
 * Human-facing sequences: application references and admission numbers.
 *
 * Each call is a single atomic INSERT ... ON CONFLICT statement, so two
 * simultaneous requests can never receive the same number. The counter also
 * heals itself: the next value is never lower than one above the highest
 * number already stored, so records created outside the counter (an import,
 * manual entry, a restored backup) cannot cause a duplicate-key failure.
 */

/** NHC-27-00042: the intake year's last two digits and a 5-digit sequence. */
export const formatApplicationReference = (sessionLabel: string, sequence: number): string => {
  const intakeYear = sessionLabel.slice(2, 4);
  return `NHC-${intakeYear}-${String(sequence).padStart(5, '0')}`;
};

/** NHC/2026/0042: enrolment year and a 4-digit sequence within that year. */
export const formatAdmissionNumber = (year: number, sequence: number): string =>
  `NHC/${year}/${String(sequence).padStart(4, '0')}`;

const nextValue = async (client: DbClient, key: string, floor: number): Promise<number> => {
  const rows = await client.$queryRaw<{ value: number }[]>`
    INSERT INTO counters ("key", "value") VALUES (${key}, ${floor + 1})
    ON CONFLICT ("key") DO UPDATE SET "value" = GREATEST(counters."value" + 1, ${floor + 1})
    RETURNING "value"
  `;
  const value = rows[0]?.value;
  if (typeof value !== 'number') throw new Error(`Counter ${key} did not return a value`);
  return value;
};

export const nextApplicationReference = async (
  client: DbClient,
  sessionLabel: string,
): Promise<string> => {
  const prefix = formatApplicationReference(sessionLabel, 0).slice(0, -5);
  const [row] = await client.$queryRaw<{ max: number | null }[]>`
    SELECT MAX(CAST(split_part("reference", '-', 3) AS integer)) AS max
    FROM applications WHERE "reference" LIKE ${`${prefix}%`} AND "reference" ~ '^NHC-[0-9]{2}-[0-9]+$'
  `;
  return formatApplicationReference(
    sessionLabel,
    await nextValue(client, `application:${sessionLabel}`, row?.max ?? 0),
  );
};

export const nextAdmissionNumber = async (client: DbClient, year: number): Promise<string> => {
  const [row] = await client.$queryRaw<{ max: number | null }[]>`
    SELECT MAX(CAST(split_part("admissionNumber", '/', 3) AS integer)) AS max
    FROM students WHERE "admissionNumber" LIKE ${`NHC/${year}/%`} AND "admissionNumber" ~ '^NHC/[0-9]{4}/[0-9]+$'
  `;
  return formatAdmissionNumber(year, await nextValue(client, `admission:${year}`, row?.max ?? 0));
};

/** INV-2627-00042 / RCT-2627-00042: session years and a 5-digit sequence. */
const sessionCode = (sessionName: string) => `${sessionName.slice(2, 4)}${sessionName.slice(7, 9)}`;

const nextSessionNumber = async (
  client: DbClient,
  kind: 'INV' | 'RCT',
  sessionName: string,
): Promise<string> => {
  const prefix = `${kind}-${sessionCode(sessionName)}-`;
  const table = kind === 'INV' ? 'invoices' : 'payments';
  const column = kind === 'INV' ? 'number' : 'receiptNumber';
  const [row] = await client.$queryRawUnsafe<{ max: number | null }[]>(
    `SELECT MAX(CAST(split_part("${column}", '-', 3) AS integer)) AS max FROM ${table} WHERE "${column}" LIKE $1`,
    `${prefix}%`,
  );
  const value = await nextValue(client, `${kind.toLowerCase()}:${sessionName}`, row?.max ?? 0);
  return `${prefix}${String(value).padStart(5, '0')}`;
};

export const nextInvoiceNumber = (client: DbClient, sessionName: string) =>
  nextSessionNumber(client, 'INV', sessionName);

export const nextReceiptNumber = (client: DbClient, sessionName: string) =>
  nextSessionNumber(client, 'RCT', sessionName);

/** RPN-2627-000042: result-checker PIN serials, per session, 6 digits. */
export const nextResultPinSerial = async (client: DbClient, sessionName: string) => {
  const prefix = `RPN-${sessionCode(sessionName)}-`;
  const [row] = await client.$queryRaw<{ max: number | null }[]>`
    SELECT MAX(CAST(split_part("serial", '-', 3) AS integer)) AS max
    FROM result_pins WHERE "serial" LIKE ${`${prefix}%`} AND "serial" ~ '^RPN-[0-9]{4}-[0-9]+$'
  `;
  const value = await nextValue(client, `rpn:${sessionName}`, row?.max ?? 0);
  return `${prefix}${String(value).padStart(6, '0')}`;
};

/** JOB-2026-00042 / SG-2026-00042: calendar year and a 5-digit sequence. */
const nextYearNumber = async (
  client: DbClient,
  kind: 'JOB' | 'SG',
  table: 'job_applications' | 'safeguarding_concerns',
  year: number,
) => {
  const prefix = `${kind}-${year}-`;
  const [row] = await client.$queryRawUnsafe<{ max: number | null }[]>(
    `SELECT MAX(CAST(split_part("reference", '-', 3) AS integer)) AS max FROM ${table} WHERE "reference" LIKE $1`,
    `${prefix}%`,
  );
  const value = await nextValue(client, `${kind.toLowerCase()}:${year}`, row?.max ?? 0);
  return `${prefix}${String(value).padStart(5, '0')}`;
};

export const nextJobApplicationReference = (client: DbClient, year: number) =>
  nextYearNumber(client, 'JOB', 'job_applications', year);

export const nextConcernReference = (client: DbClient, year: number) =>
  nextYearNumber(client, 'SG', 'safeguarding_concerns', year);
