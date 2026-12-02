'use client';

/**
 * Scores typed but not yet saved, kept on this device so a dead battery, a
 * closed tab or a lost network never costs a teacher their typing. Only the
 * student's internal id and the score are kept, no name, under the signed-in
 * person's own id, and each is removed the moment the server has it.
 */

const PREFIX = 'nhc-scores';
const KEEP_DAYS = 14;

export type DraftCell = { text: string; was: number | null };
type Draft = { at: number; cells: Record<string, DraftCell> };

export type SheetId = { userId: string; classId: string; subjectId: string; termId: string };

const keyOf = (sheet: SheetId) =>
  `${PREFIX}:${sheet.userId}:${sheet.classId}:${sheet.subjectId}:${sheet.termId}`;

const isCell = (value: unknown): value is DraftCell =>
  typeof value === 'object' &&
  value !== null &&
  'text' in value &&
  typeof value.text === 'string' &&
  value.text.length <= 8 &&
  'was' in value &&
  (value.was === null || typeof value.was === 'number');

const parse = (raw: string | null): Draft | null => {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<Draft>;
    if (typeof value.at !== 'number' || Date.now() - value.at > KEEP_DAYS * 86_400_000) return null;
    const cells = Object.entries(value.cells ?? {}).filter(([, cell]) => isCell(cell));
    return { at: value.at, cells: Object.fromEntries(cells) };
  } catch {
    return null;
  }
};

export const readDraft = (sheet: SheetId): Record<string, DraftCell> => {
  try {
    return parse(window.localStorage.getItem(keyOf(sheet)))?.cells ?? {};
  } catch {
    return {};
  }
};

/** False when this device will not keep anything (private browsing, full storage). */
export const writeDraft = (sheet: SheetId, cells: Record<string, DraftCell>): boolean => {
  try {
    if (Object.keys(cells).length === 0) window.localStorage.removeItem(keyOf(sheet));
    else window.localStorage.setItem(keyOf(sheet), JSON.stringify({ at: Date.now(), cells }));
    return true;
  } catch {
    return false;
  }
};

/** Forgets drafts nobody came back for. */
export const dropOldDrafts = (): void => {
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith(`${PREFIX}:`) && !parse(window.localStorage.getItem(key))) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    // Storage can be blocked; there is nothing to tidy then.
  }
};

// ── "Go to the next student by itself", remembered on this device ──────────────────────────

const AUTO_KEY = 'nhc-scores-auto';
const listeners = new Set<() => void>();

export const subscribeAuto = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** On by default on a phone, where every tap on the next box is a tap too many. */
export const readAuto = (): boolean => {
  try {
    const saved = window.localStorage.getItem(AUTO_KEY);
    if (saved !== null) return saved === '1';
  } catch {
    // Fall through to the default.
  }
  return window.matchMedia('(pointer: coarse)').matches;
};

export const writeAuto = (value: boolean): void => {
  try {
    window.localStorage.setItem(AUTO_KEY, value ? '1' : '0');
  } catch {
    // The choice simply does not outlive this page.
  }
  listeners.forEach((listener) => listener());
};
