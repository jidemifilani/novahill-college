import { SCORE_LIMITS, isValidComponentScore, type ScoreComponent } from './grading';

/**
 * The thinking behind the score sheet: reading what was typed, knowing when a
 * score is finished, and placing a block pasted from a spreadsheet. Pure
 * functions, shared by the sheet and its tests.
 */

export const PARTS = ['ca1', 'ca2', 'exam'] as const satisfies readonly ScoreComponent[];

export const PART_LABEL: Record<ScoreComponent, string> = {
  ca1: 'Test 1',
  ca2: 'Test 2',
  exam: 'Exam',
};

export type CellKey = `${string}:${ScoreComponent}`;
export const cellKey = (studentId: string, part: ScoreComponent): CellKey => `${studentId}:${part}`;

export const toText = (value: number | null): string => (value === null ? '' : String(value));

/** The score a cell holds, null when it is empty, or 'invalid'. */
export const readScore = (text: string, part: ScoreComponent): number | null | 'invalid' => {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  if (!/^\d{1,3}$/.test(trimmed)) return 'invalid';
  const value = Number.parseInt(trimmed, 10);
  return isValidComponentScore(part, value) ? value : 'invalid';
};

/**
 * True when no further digit could belong to this score, so the sheet may move
 * on by itself: 14, or a 3 out of 20 (30 would be too many). A 1 or a 2 waits,
 * because 10 to 20 may still be coming.
 */
export const isFinished = (text: string, part: ScoreComponent): boolean => {
  const value = readScore(text, part);
  if (value === null || value === 'invalid') return false;
  const max = SCORE_LIMITS[part];
  return text.trim().length >= String(max).length || value * 10 > max;
};

/** Lower case without accents or dots, so "olatunji" is Ọlátúnjí. */
const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Every word typed must be part of the student's name or admission number. */
export const matchesFind = (
  find: string,
  student: { name: string; admissionNumber: string },
): boolean => {
  const text = fold(`${student.name} ${student.admissionNumber}`);
  return fold(find)
    .split(/[\s,]+/)
    .every((word) => text.includes(word));
};

// ── Pasting from a spreadsheet ──────────────────────────────────────────────

export type SheetStudent = { studentId: string; admissionNumber: string; name: string };
export type PastedCell = { studentId: string; part: ScoreComponent; text: string };
export type Pasted = {
  cells: PastedCell[];
  /** Lines whose student was not found, as pasted. */
  unmatched: string[];
  /** Lines or columns that ran off the end of the sheet. */
  extra: number;
};

const words = (text: string): string[] =>
  fold(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .sort();

/** A score as spreadsheets give it: "15", "15.0" or " 15 ". Dashes mean none. */
const tidy = (cell: string): string => {
  const text = cell.trim();
  if (/^[-–—]+$/.test(text)) return '';
  return /^\d{1,3}\.0+$/.test(text) ? text.slice(0, text.indexOf('.')) : text;
};

const looksLikeScore = (cell: string) => /^\d{1,3}$/.test(tidy(cell));

const findStudent = (cells: string[], students: SheetStudent[]): SheetStudent | null => {
  const label = cells.filter((cell) => cell.trim() && !looksLikeScore(cell));
  for (const cell of label) {
    const number = cell.trim().toUpperCase();
    const match = students.find((student) => student.admissionNumber.toUpperCase() === number);
    if (match) return match;
  }
  const given = words(label.join(' '));
  if (given.length < 2) return null;
  const same = students.filter((student) => words(student.name).join(' ') === given.join(' '));
  if (same.length === 1) return same[0] ?? null;
  // A middle name on one side only, as long as it points to one student.
  const close = students.filter((student) => {
    const own = words(student.name);
    return (
      own.length >= 2 &&
      (own.every((word) => given.includes(word)) || given.every((word) => own.includes(word)))
    );
  });
  return close.length === 1 ? (close[0] ?? null) : null;
};

/**
 * Where a pasted block goes. Numbers alone fill down from the cell pasted
 * into, in the order on screen. Lines that start with a name or an admission
 * number go to that student, in whatever order they come. Returns null for a
 * single value, which is an ordinary paste.
 */
export const placePaste = (
  text: string,
  students: SheetStudent[],
  at: { row: number; part: ScoreComponent },
): Pasted | null => {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
  const table = lines.map((line) => line.split(/\t|,(?=\s*\d|\s*$)/));
  if (lines.length === 1 && (table[0]?.length ?? 0) === 1) return null;

  const first = PARTS.indexOf(at.part);
  const parts = PARTS.slice(first);
  const result: Pasted = { cells: [], unmatched: [], extra: 0 };
  const named = table.some((cells) =>
    cells.some((cell) => cell.trim() && !looksLikeScore(cell) && /[a-z]/i.test(cell)),
  );

  const put = (student: SheetStudent, scores: string[]) => {
    scores.forEach((score, index) => {
      const value = tidy(score);
      const part = parts[index];
      // A blank never erases a score that is already there.
      if (value === '') return;
      if (!part) result.extra += 1;
      else result.cells.push({ studentId: student.studentId, part, text: value });
    });
  };

  if (!named) {
    table.forEach((cells, offset) => {
      const student = students[at.row + offset];
      if (student) put(student, cells);
      else if (cells.some((cell) => tidy(cell) !== '')) result.extra += 1;
    });
    return result;
  }

  table.forEach((cells, index) => {
    if (cells.every((cell) => cell.trim() === '')) return;
    const student = findStudent(cells, students);
    if (student) {
      // Everything after the last label is a score, blanks included.
      let last = -1;
      cells.forEach((cell, position) => {
        if (cell.trim() && !looksLikeScore(cell) && /[a-z/]/i.test(cell)) last = position;
      });
      put(student, cells.slice(last + 1));
    } else if (index > 0 || cells.some(looksLikeScore)) {
      result.unmatched.push(cells.join(' ').trim());
    }
    // A first line without any score is the heading row.
  });
  return result;
};
