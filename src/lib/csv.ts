import 'server-only';

/**
 * CSV export with spreadsheet formula-injection protection: a cell starting
 * with = + - @ or a tab is prefixed with an apostrophe so Excel and Sheets
 * show it as text instead of executing it. Applicant-supplied text ends up in
 * these files, so this is not optional.
 */

const FORMULA_START = /^[=+\-@\t\r]/;

const cell = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  let text = value instanceof Date ? value.toISOString() : String(value);
  if (FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const toCsv = (headers: readonly string[], rows: readonly (readonly unknown[])[]): string =>
  // A BOM so Excel opens UTF-8 (Yoruba names, the naira sign) correctly.
  `﻿${[headers, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;

export const csvResponse = (filename: string, body: string): Response =>
  new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename.replace(/[^A-Za-z0-9._-]/g, '_')}"`,
      'Cache-Control': 'no-store',
    },
  });
