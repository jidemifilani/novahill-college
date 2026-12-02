'use client';

import { Check, CloudOff, LoaderCircle, Lock, Save, Search, TriangleAlert } from 'lucide-react';
import {
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Input } from '@/components/ui/form';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import { readAuto, subscribeAuto, writeAuto } from '@/lib/client/score-drafts';
import { SCORE_LIMITS, computeResult, type ScoreComponent } from '@/lib/grading';
import {
  PARTS,
  PART_LABEL,
  cellKey,
  isFinished,
  matchesFind,
  placePaste,
  readScore,
  toText,
} from '@/lib/score-entry';
import { cn } from '@/lib/utils';

import { useScoreSheet, type SaveState, type SheetRow } from './use-score-sheet';

/**
 * Score entry, made for a phone in one hand and a pile of scripts in the
 * other. On a phone one part is shown at a time (Test 1, Test 2 or Exam) with
 * one big box per student; on a wider screen all three sit side by side.
 *
 *  - Scores save by themselves and survive a lost network (use-score-sheet).
 *  - Enter or the arrow keys move between students; a finished score can move
 *    on by itself, if the teacher leaves that switched on.
 *  - "Find a student" is for scripts in no particular order: type part of a
 *    name, Enter, type the score, Enter, and the box is ready for the next.
 *  - A column, a block or a list with names can be pasted from a spreadsheet.
 */

const inputId = (studentId: string, part: ScoreComponent) => `score-${studentId}-${part}`;

const focusCell = (studentId: string, part: ScoreComponent): boolean => {
  const element = document.getElementById(inputId(studentId, part));
  if (!(element instanceof HTMLInputElement) || element.offsetParent === null) return false;
  element.focus({ preventScroll: true });
  // Clear of the sticky bars above and below, and of a phone's keyboard.
  element.scrollIntoView({ block: 'center' });
  return true;
};

const clock = (date: Date) =>
  date.toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' });

const StateLine = ({
  state,
  waiting,
  open,
}: {
  state: SaveState;
  waiting: number;
  /** Scores that cannot be saved until the teacher corrects or settles them. */
  open: number;
}) => {
  const line = 'inline-flex items-center gap-1.5 text-sm font-medium';
  switch (state.kind) {
    case 'saving':
    case 'waiting':
      return (
        <span className={cn(line, 'text-muted')}>
          <LoaderCircle aria-hidden size={16} strokeWidth={1.75} className="animate-spin" /> Saving…
        </span>
      );
    case 'offline':
      return (
        <span className={cn(line, 'text-warning')}>
          <CloudOff aria-hidden size={16} strokeWidth={1.75} />
          No network. {waiting} {waiting === 1 ? 'score is' : 'scores are'} kept on this device.
        </span>
      );
    case 'problem':
      return (
        <span className={cn(line, 'text-danger')}>
          <TriangleAlert aria-hidden size={16} strokeWidth={1.75} /> Not saved
        </span>
      );
    default:
      return (
        <span className={cn(line, 'text-success')}>
          <Check aria-hidden size={16} strokeWidth={1.75} />
          {open > 0
            ? 'The rest is saved'
            : state.at
              ? `Saved at ${clock(state.at)}`
              : 'Everything is saved'}
        </span>
      );
  }
};

export const ScoreSheet = ({
  userId,
  classId,
  subjectId,
  termId,
  rows,
  canEdit,
  published,
}: {
  userId: string;
  classId: string;
  subjectId: string;
  termId: string;
  rows: SheetRow[];
  canEdit: boolean;
  published: boolean;
}) => {
  const editable = canEdit && !published;
  const sheet = useMemo(
    () => ({ userId, classId, subjectId, termId }),
    [userId, classId, subjectId, termId],
  );
  const { cells, state, restored, kept, put, settle, save } = useScoreSheet(sheet, rows, editable);
  const auto = useSyncExternalStore(subscribeAuto, readAuto, () => false);
  const [find, setFind] = useState('');
  const findBox = useRef<HTMLInputElement>(null);
  // Open at the first part that still has gaps.
  const [active, setActive] = useState<ScoreComponent>(
    () => PARTS.find((part) => rows.some((row) => row[part] === null)) ?? 'exam',
  );

  const items = rows.map((row) => {
    const parts = PARTS.map((part) => {
      const cell = cells[cellKey(row.studentId, part)] ?? { text: '', saved: null };
      return { part, cell, value: readScore(cell.text, part) };
    });
    const number = (part: ScoreComponent) => {
      const value = parts.find((entry) => entry.part === part)?.value ?? null;
      return value === 'invalid' ? null : value;
    };
    return {
      row,
      parts,
      result: computeResult({ ca1: number('ca1'), ca2: number('ca2'), exam: number('exam') }),
    };
  });
  const needle = find.trim();
  const shown = needle ? items.filter((item) => matchesFind(needle, item.row)) : items;

  const flat = items.flatMap((item) => item.parts);
  const entered = (part: ScoreComponent) =>
    flat.filter((entry) => entry.part === part && typeof entry.value === 'number').length;
  const complete = items.filter((item) => item.result.total !== null).length;
  const invalid = flat.filter((entry) => entry.value === 'invalid').length;
  const clashes = flat.filter((entry) => 'theirs' in entry.cell).length;
  const waiting = flat.filter(
    (entry) => entry.value !== 'invalid' && entry.value !== entry.cell.saved,
  ).length;

  const backToFind = () => {
    setFind('');
    findBox.current?.focus();
  };

  /** Down the list in the same part; at the end, to the top of the next part. */
  const move = (index: number, part: ScoreComponent, step: 1 | -1) => {
    for (let at = index + step; at >= 0 && at < shown.length; at += step) {
      const next = shown[at];
      if (next && focusCell(next.row.studentId, part)) return;
    }
    if (step === 1 && needle) backToFind();
  };

  const type = (index: number, studentId: string, part: ScoreComponent, text: string) => {
    put([{ key: cellKey(studentId, part), text }]);
    if (!auto || !isFinished(text, part)) return;
    if (needle) backToFind();
    else move(index, part, 1);
  };

  const onKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
    index: number,
    part: ScoreComponent,
  ) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (needle) backToFind();
      else move(index, part, event.shiftKey ? -1 : 1);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      move(index, part, event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const next = PARTS[PARTS.indexOf(part) + (event.key === 'ArrowRight' ? 1 : -1)];
      const student = shown[index];
      const { selectionStart, selectionEnd, value } = event.currentTarget;
      const whole = selectionStart === 0 && selectionEnd === value.length;
      if (next && student && whole && focusCell(student.row.studentId, next)) {
        event.preventDefault();
      }
    }
  };

  const onPaste = (
    event: ClipboardEvent<HTMLInputElement>,
    index: number,
    part: ScoreComponent,
  ) => {
    const pasted = placePaste(
      event.clipboardData.getData('text'),
      shown.map((item) => item.row),
      { row: index, part },
    );
    if (!pasted) return;
    event.preventDefault();
    const before = pasted.cells.map(({ studentId, part: column }) => {
      const key = cellKey(studentId, column);
      return { key, text: cells[key]?.text ?? '' };
    });
    put(pasted.cells.map((cell) => ({ key: cellKey(cell.studentId, cell.part), text: cell.text })));
    const missed = pasted.unmatched.length + pasted.extra;
    const notes = [
      pasted.unmatched.length > 0
        ? `Not found in this class: ${pasted.unmatched.slice(0, 3).join('; ')}${pasted.unmatched.length > 3 ? '…' : ''}`
        : '',
      pasted.extra > 0 ? `${pasted.extra} did not fit on the sheet.` : '',
    ];
    (missed > 0 ? toast.error : toast.success)(
      `${pasted.cells.length} ${pasted.cells.length === 1 ? 'score' : 'scores'} filled in`,
      {
        description: notes.filter(Boolean).join(' ') || 'Check them, then carry on.',
        action: { label: 'Undo', onClick: () => put(before) },
      },
    );
  };

  const nextEmpty = () => {
    setFind('');
    // After the list has been drawn in full again.
    window.setTimeout(() => {
      const gap =
        items.find((item) => item.parts.some((e) => e.part === active && e.value === null)) ?? null;
      if (gap && focusCell(gap.row.studentId, active)) return;
      const other = items
        .flatMap((item) => item.parts.map((entry) => ({ ...entry, id: item.row.studentId })))
        .find((entry) => entry.value === null);
      if (!other) return;
      setActive(other.part);
      window.setTimeout(() => focusCell(other.id, other.part), 0);
    }, 0);
  };

  return (
    <div className="flex flex-col gap-4">
      {published ? (
        <InlineAlert tone="info" title="Published and locked" live={false}>
          Students can already see these results. Ask the exams officer to withdraw publication
          before changing any score.
        </InlineAlert>
      ) : !canEdit ? (
        <InlineAlert tone="info" title="View only" live={false}>
          You can view this sheet. Only the subject teacher or the exams office can change it.
        </InlineAlert>
      ) : null}
      {restored > 0 ? (
        <InlineAlert tone="success" title="Your earlier work is here">
          {restored} {restored === 1 ? 'score' : 'scores'} you typed on this device before, but that
          had not been saved, {restored === 1 ? 'is' : 'are'} back on the sheet.
        </InlineAlert>
      ) : null}
      {state.kind === 'problem' ? (
        <InlineAlert tone="danger" title="These scores were not saved">
          {state.message} What you typed is still here.
        </InlineAlert>
      ) : null}
      {clashes > 0 ? (
        <InlineAlert tone="warning" title="Somebody else changed a score">
          {clashes === 1 ? 'One score was' : `${clashes} scores were`} changed by another person
          while you were working. Choose which to keep, beside the student.
        </InlineAlert>
      ) : null}
      {!kept ? (
        <InlineAlert tone="warning" title="Keep this page open" live={false}>
          This browser does not let the page keep unsaved scores on the device. Wait for
          &ldquo;Saved&rdquo; before you close it.
        </InlineAlert>
      ) : null}

      <fieldset className="md:hidden">
        <legend className="sr-only">Which score?</legend>
        <div className="grid grid-cols-3 gap-2">
          {PARTS.map((part) => (
            <label
              key={part}
              className="border-line-strong bg-surface has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:ring-accent flex min-h-14 cursor-pointer flex-col items-center justify-center rounded-md border-2 px-2 has-focus-visible:ring-2"
            >
              <input
                type="radio"
                name="score-part"
                className="sr-only"
                checked={active === part}
                onChange={() => setActive(part)}
              />
              <span className="text-fg font-semibold">{PART_LABEL[part]}</span>
              <span className="text-muted text-xs tabular-nums">
                {entered(part)} of {rows.length}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {editable ? (
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-col gap-1.5 md:w-80">
            <label htmlFor="find-student" className="text-fg text-sm font-medium max-md:sr-only">
              Find a student
            </label>
            <div className="relative">
              <Search
                aria-hidden
                size={20}
                strokeWidth={1.75}
                className="text-muted pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
              />
              <Input
                id="find-student"
                ref={findBox}
                value={find}
                autoComplete="off"
                enterKeyHint="next"
                placeholder="Name or admission number"
                aria-describedby="find-student-hint"
                className="pl-10"
                onChange={(event) => setFind(event.target.value)}
                onKeyDown={(event) => {
                  const first = shown[0];
                  if (event.key !== 'Enter' || !first || !needle) return;
                  event.preventDefault();
                  focusCell(first.row.studentId, active);
                }}
              />
            </div>
            <p id="find-student-hint" className="text-subtle text-sm max-md:sr-only">
              For scripts in any order: part of the name, Enter, the score, Enter.
            </p>
          </div>
          <div className="md:w-72">
            <Switch
              id="score-auto"
              checked={auto}
              onCheckedChange={writeAuto}
              label="Go to the next student by itself"
            />
          </div>
        </div>
      ) : null}

      <div className="glass rounded-lg">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">
            Score sheet. Tests are out of 20 and the exam is out of 60. Enter goes to the next
            student; the arrow keys move between scores.
          </caption>
          <thead>
            <tr className="border-line border-b">
              <th
                scope="col"
                className="text-subtle px-3 py-3 text-xs font-semibold uppercase sm:px-4"
              >
                Student
              </th>
              {PARTS.map((part) => (
                <th
                  key={part}
                  scope="col"
                  className={cn(
                    'text-subtle px-2 py-3 text-right text-xs font-semibold uppercase',
                    part !== active && 'max-md:hidden',
                  )}
                >
                  {PART_LABEL[part]}{' '}
                  <span className="whitespace-nowrap">({SCORE_LIMITS[part]})</span>
                </th>
              ))}
              <th
                scope="col"
                className="text-subtle px-3 py-3 text-right text-xs font-semibold uppercase sm:px-4"
              >
                Total
              </th>
              <th
                scope="col"
                className="text-subtle hidden px-4 py-3 text-right text-xs font-semibold uppercase sm:table-cell"
              >
                Grade
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((item, index) => (
              <tr
                key={item.row.studentId}
                className="border-line focus-within:bg-accent-soft border-b last:border-b-0"
              >
                <th scope="row" className="px-3 py-2 font-normal sm:px-4">
                  <span className="text-fg block font-medium">{item.row.name}</span>
                  <span className="text-subtle text-xs tabular-nums">
                    {item.row.admissionNumber}
                  </span>
                  {item.parts.map(({ part, cell, value }) =>
                    'theirs' in cell ? (
                      <span key={part} className="mt-2 flex flex-col gap-2">
                        <span className="text-fg text-sm">
                          {PART_LABEL[part]}: someone put{' '}
                          <strong>{toText(cell.theirs ?? null) || 'nothing'}</strong>, you typed{' '}
                          <strong>{cell.text || 'nothing'}</strong>.
                        </span>
                        <span className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={value === 'invalid'}
                            onClick={() => settle(cellKey(item.row.studentId, part), 'mine')}
                          >
                            Keep mine
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => settle(cellKey(item.row.studentId, part), 'theirs')}
                          >
                            Use theirs
                          </Button>
                        </span>
                      </span>
                    ) : null,
                  )}
                </th>
                {item.parts.map(({ part, cell, value }) => {
                  const id = inputId(item.row.studentId, part);
                  const bad = value === 'invalid';
                  return (
                    <td
                      key={part}
                      className={cn('px-2 py-2 text-right', part !== active && 'max-md:hidden')}
                    >
                      <input
                        id={id}
                        aria-label={`${PART_LABEL[part]} for ${item.row.name}`}
                        aria-invalid={bad || undefined}
                        aria-describedby={bad ? `${id}-error` : undefined}
                        inputMode="numeric"
                        enterKeyHint="next"
                        autoComplete="off"
                        maxLength={4}
                        readOnly={!editable}
                        value={cell.text}
                        onFocus={(event) => event.currentTarget.select()}
                        onChange={(event) =>
                          type(index, item.row.studentId, part, event.target.value)
                        }
                        onKeyDown={(event) => onKeyDown(event, index, part)}
                        onPaste={(event) => onPaste(event, index, part)}
                        className={cn(
                          'border-line-strong bg-canvas-raised text-fg h-12 w-20 rounded-md border px-3 text-right text-lg font-semibold tabular-nums outline-none md:h-11 md:w-18 md:text-base',
                          'focus-visible:border-accent focus-visible:ring-accent/40 focus-visible:ring-2',
                          bad && 'border-danger bg-danger-soft',
                          !editable && 'cursor-default opacity-80',
                        )}
                      />
                      {bad ? (
                        <span id={`${id}-error`} className="text-danger mt-1 block text-xs">
                          0 to {SCORE_LIMITS[part]}
                        </span>
                      ) : null}
                    </td>
                  );
                })}
                <td className="text-fg px-3 py-2 text-right text-base font-semibold tabular-nums sm:px-4">
                  {item.result.total ?? <span className="text-subtle font-normal">-</span>}
                  {item.result.grade ? (
                    <span className="text-muted block text-xs font-medium sm:hidden">
                      {item.result.grade}
                    </span>
                  ) : null}
                </td>
                <td className="hidden px-4 py-2 text-right font-semibold sm:table-cell">
                  {item.result.grade ?? <span className="text-subtle font-normal">-</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 ? (
          <p className="text-muted px-4 py-8 text-center">
            No student in this class matches &ldquo;{find.trim()}&rdquo;.
          </p>
        ) : null}
      </div>

      <div
        data-save-bar
        className="bg-surface border-line-strong shadow-depth sticky bottom-3 z-10 flex flex-col gap-2 rounded-lg border px-4 py-3"
      >
        <div
          role="progressbar"
          aria-label="Students with all three scores"
          aria-valuemin={0}
          aria-valuemax={rows.length}
          aria-valuenow={complete}
          className="bg-surface-strong h-2 overflow-hidden rounded-full"
        >
          <div
            className="bg-accent h-full origin-left rounded-full transition-transform duration-200"
            style={{ transform: `scaleX(${rows.length ? complete / rows.length : 0})` }}
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-x-4 gap-y-0.5 md:flex-1 md:flex-row md:items-center md:justify-between">
            <p className="text-fg text-sm">
              <span className="font-semibold tabular-nums">
                {complete} of {rows.length}
              </span>{' '}
              complete
              {invalid > 0 ? (
                <span className="text-danger font-medium">
                  {' '}
                  · {invalid} {invalid === 1 ? 'score' : 'scores'} to correct
                </span>
              ) : null}
            </p>
            {editable ? (
              <StateLine state={state} waiting={waiting} open={invalid + clashes} />
            ) : null}
          </div>
          {editable ? (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              {complete < rows.length ? (
                <Button type="button" variant="secondary" size="sm" onClick={nextEmpty}>
                  Next empty
                </Button>
              ) : null}
              {waiting > 0 && state.kind !== 'saving' ? (
                <Button
                  type="button"
                  size="sm"
                  // While typing, the sheet saves by itself within a second or
                  // two; a phone has no room for a button that says so.
                  className={cn(state.kind === 'waiting' && 'max-md:hidden')}
                  onClick={() => void save()}
                >
                  <Save aria-hidden size={16} strokeWidth={1.75} /> Save now
                </Button>
              ) : null}
            </div>
          ) : (
            <span className="text-subtle inline-flex items-center gap-1.5 text-sm">
              <Lock aria-hidden size={16} strokeWidth={1.75} /> Read only
            </span>
          )}
        </div>
        {/* Announced only when something needs attention, not after every score. */}
        <p role="status" className="sr-only">
          {state.kind === 'offline'
            ? 'No network. Scores are kept on this device and will be saved when it returns.'
            : ''}
        </p>
      </div>
    </div>
  );
};
