'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError, api, toErrorMessage } from '@/lib/client/api';
import { dropOldDrafts, readDraft, writeDraft, type SheetId } from '@/lib/client/score-drafts';
import type { ScoreComponent } from '@/lib/grading';
import { PARTS, cellKey, readScore, toText, type CellKey } from '@/lib/score-entry';

/**
 * Saving for the score sheet. Every score is kept on the device as it is
 * typed and sent to the server a moment later, so there is no Save button to
 * forget. Only changed cells are sent, each with what the screen showed
 * before, so nobody else's score is ever overwritten unseen.
 */

export type SheetRow = {
  studentId: string;
  admissionNumber: string;
  name: string;
  ca1: number | null;
  ca2: number | null;
  exam: number | null;
};

export type Cell = {
  text: string;
  /** What the server is known to hold. */
  saved: number | null;
  /** Set when somebody else changed the score: what they put. */
  theirs?: number | null;
};
export type Cells = Record<CellKey, Cell>;

export type SaveState =
  | { kind: 'saved'; at: Date | null }
  | { kind: 'saving' }
  | { kind: 'waiting' }
  | { kind: 'offline' }
  | { kind: 'problem'; message: string };

const PAUSE_MS = 800;
const LONGEST_WAIT_MS = 4000;
const RETRY_MS = 15_000;

const split = (key: string): [string, ScoreComponent] => {
  const at = key.lastIndexOf(':');
  return [key.slice(0, at), key.slice(at + 1) as ScoreComponent];
};

const partOf = (key: string) => split(key)[1];

const fromRows = (rows: SheetRow[]): Cells =>
  Object.fromEntries(
    rows.flatMap((row) =>
      PARTS.map((part) => [
        cellKey(row.studentId, part),
        { text: toText(row[part]), saved: row[part] },
      ]),
    ),
  ) as Cells;

/** Typed, sensible, different from the server and not waiting for a decision. */
const isPending = (key: string, cell: Cell): boolean => {
  if ('theirs' in cell) return false;
  const value = readScore(cell.text, partOf(key));
  return value !== 'invalid' && value !== cell.saved;
};

/** Not safely on the server, for whatever reason. */
const isUnsaved = (key: string, cell: Cell): boolean =>
  'theirs' in cell || readScore(cell.text, partOf(key)) !== cell.saved;

export const useScoreSheet = (sheet: SheetId, rows: SheetRow[], editable: boolean) => {
  const [cells, setCells] = useState<Cells>(() => fromRows(rows));
  const [state, setState] = useState<SaveState>({ kind: 'saved', at: null });
  const [restored, setRestored] = useState(0);
  const [kept, setKept] = useState(true);
  // The newest cells, for work that runs after the render that started it.
  const latest = useRef(cells);
  const timer = useRef<number | undefined>(undefined);
  const dirtySince = useRef<number | null>(null);
  const busy = useRef(false);
  // Lets a timer call the newest save without restarting it on every render.
  const saveRef = useRef<() => Promise<void>>(async () => undefined);
  const { userId, classId, subjectId, termId } = sheet;

  const apply = useCallback(
    (change: (current: Cells) => Cells) => {
      const next = change(latest.current);
      latest.current = next;
      setCells(next);
      const unsaved = Object.entries(next).filter(([key, cell]) => isUnsaved(key, cell));
      setKept(
        writeDraft(
          { userId, classId, subjectId, termId },
          Object.fromEntries(
            unsaved.map(([key, cell]) => [key, { text: cell.text.slice(0, 8), was: cell.saved }]),
          ),
        ),
      );
      return next;
    },
    [userId, classId, subjectId, termId],
  );

  const save = useCallback(async (): Promise<void> => {
    window.clearTimeout(timer.current);
    if (busy.current) return;
    const sent = Object.entries(latest.current)
      .filter(([key, cell]) => isPending(key, cell))
      .slice(0, 200)
      .map(([key, cell]) => {
        const [studentId, part] = split(key);
        return {
          studentId,
          part,
          value: readScore(cell.text, part) as number | null,
          was: cell.saved,
        };
      });
    if (sent.length === 0) {
      dirtySince.current = null;
      setState((current) =>
        current.kind === 'waiting' || current.kind === 'offline'
          ? { kind: 'saved', at: null }
          : current,
      );
      return;
    }
    busy.current = true;
    dirtySince.current = null;
    setState({ kind: 'saving' });
    let again = 0;
    try {
      const result = await api.patch<{
        conflicts: { studentId: string; part: ScoreComponent; current: number | null }[];
      }>('/api/admin/results/sheet', { classId, subjectId, termId, changes: sent });
      const clash = new Map(
        result.conflicts.map((item) => [cellKey(item.studentId, item.part), item.current]),
      );
      const after = apply((current) => {
        const next = { ...current };
        for (const change of sent) {
          const key = cellKey(change.studentId, change.part);
          const cell = next[key];
          if (!cell) continue;
          const theirs = clash.get(key);
          // The text stays as it is: more may have been typed meanwhile.
          next[key] =
            theirs === undefined
              ? { text: cell.text, saved: change.value }
              : { text: cell.text, saved: cell.saved, theirs };
        }
        return next;
      });
      const more = Object.entries(after).some(([key, cell]) => isPending(key, cell));
      setState(more ? { kind: 'waiting' } : { kind: 'saved', at: new Date() });
      again = more ? PAUSE_MS : 0;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 0 || error.status >= 500)) {
        setState({ kind: 'offline' });
        again = RETRY_MS;
      } else if (error instanceof ApiError && error.status === 429) {
        setState({ kind: 'waiting' });
        again = RETRY_MS;
      } else {
        setState({ kind: 'problem', message: toErrorMessage(error) });
      }
    } finally {
      busy.current = false;
    }
    if (again > 0) timer.current = window.setTimeout(() => void saveRef.current(), again);
  }, [apply, classId, subjectId, termId]);

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  /** A moment after the last key, and at the latest a few seconds after the first. */
  const soon = useCallback(() => {
    const now = Date.now();
    dirtySince.current ??= now;
    const wait = Math.min(PAUSE_MS, Math.max(0, dirtySince.current + LONGEST_WAIT_MS - now));
    setState((current) => (current.kind === 'offline' ? current : { kind: 'waiting' }));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void saveRef.current(), wait);
  }, []);

  const put = useCallback(
    (changes: { key: CellKey; text: string }[]) => {
      apply((current) => {
        const next = { ...current };
        for (const { key, text } of changes) {
          const cell = next[key];
          if (cell) next[key] = { text, saved: cell.saved };
        }
        return next;
      });
      soon();
    },
    [apply, soon],
  );

  /** Somebody else changed it: keep what this teacher typed, or take theirs. */
  const settle = useCallback(
    (key: CellKey, keep: 'mine' | 'theirs') => {
      apply((current) => {
        const cell = current[key];
        if (!cell || !('theirs' in cell)) return current;
        const theirs = cell.theirs ?? null;
        return {
          ...current,
          [key]: { text: keep === 'mine' ? cell.text : toText(theirs), saved: theirs },
        };
      });
      soon();
    },
    [apply, soon],
  );

  // What was typed here before and never reached the server.
  useEffect(() => {
    if (!editable) return;
    const start = window.setTimeout(() => {
      dropOldDrafts();
      const draft = readDraft({ userId, classId, subjectId, termId });
      let count = 0;
      apply((current) => {
        const next = { ...current };
        for (const [key, item] of Object.entries(draft)) {
          const cell = next[key as CellKey];
          if (!cell || readScore(item.text, partOf(key)) === cell.saved) continue;
          // Typed on this very page in the moment before this ran: not earlier work.
          if (cell.text === item.text) continue;
          count += 1;
          next[key as CellKey] =
            item.was === cell.saved
              ? { text: item.text, saved: cell.saved }
              : { text: item.text, saved: cell.saved, theirs: cell.saved };
        }
        return next;
      });
      if (count > 0) {
        setRestored(count);
        void saveRef.current();
      }
    }, 0);
    return () => window.clearTimeout(start);
  }, [apply, editable, userId, classId, subjectId, termId]);

  useEffect(() => {
    const now = () => void saveRef.current();
    const hidden = () => {
      if (document.visibilityState === 'hidden') now();
    };
    const leaving = (event: BeforeUnloadEvent) => {
      if (Object.entries(latest.current).some(([key, cell]) => isUnsaved(key, cell))) {
        event.preventDefault();
      }
    };
    window.addEventListener('online', now);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('beforeunload', leaving);
    return () => {
      window.removeEventListener('online', now);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('beforeunload', leaving);
      window.clearTimeout(timer.current);
      // Leaving the page by a link: send what is left. The draft stays until it arrives.
      now();
    };
  }, []);

  return { cells, state, restored, kept, put, settle, save };
};
