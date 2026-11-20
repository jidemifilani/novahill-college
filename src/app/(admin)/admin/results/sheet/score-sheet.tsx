'use client';

import { Lock, Save } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { toast } from '@/components/ui/toast';
import { ApiError, api, toErrorMessage } from '@/lib/client/api';
import {
  SCORE_LIMITS,
  computeResult,
  isValidComponentScore,
  type ScoreComponent,
} from '@/lib/grading';
import { cn } from '@/lib/utils';

/**
 * Score entry grid. Totals and grades preview live with the same functions the
 * server uses, invalid cells are flagged as you type, and leaving with unsaved
 * changes asks first. The server re-validates everything and re-checks that
 * this teacher may edit this sheet.
 */

type Row = {
  studentId: string;
  admissionNumber: string;
  name: string;
  ca1: number | null;
  ca2: number | null;
  exam: number | null;
};

type Draft = Record<string, Record<ScoreComponent, string>>;

const COMPONENTS: { key: ScoreComponent; label: string }[] = [
  { key: 'ca1', label: `Test 1 (${SCORE_LIMITS.ca1})` },
  { key: 'ca2', label: `Test 2 (${SCORE_LIMITS.ca2})` },
  { key: 'exam', label: `Exam (${SCORE_LIMITS.exam})` },
];

const toText = (value: number | null) => (value === null ? '' : String(value));
const toNumber = (text: string): number | null | 'invalid' => {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  if (!/^\d{1,3}$/.test(trimmed)) return 'invalid';
  return Number.parseInt(trimmed, 10);
};

export const ScoreSheet = ({
  classId,
  subjectId,
  termId,
  rows,
  canEdit,
  published,
}: {
  classId: string;
  subjectId: string;
  termId: string;
  rows: Row[];
  canEdit: boolean;
  published: boolean;
}) => {
  const router = useRouter();
  const initial = useMemo<Draft>(
    () =>
      Object.fromEntries(
        rows.map((row) => [
          row.studentId,
          { ca1: toText(row.ca1), ca2: toText(row.ca2), exam: toText(row.exam) },
        ]),
      ),
    [rows],
  );
  const [draft, setDraft] = useState<Draft>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverCells, setServerCells] = useState<Set<string>>(new Set());

  const dirty = useMemo(
    () =>
      rows.some((row) =>
        COMPONENTS.some(({ key }) => draft[row.studentId]?.[key] !== initial[row.studentId]?.[key]),
      ),
    [draft, initial, rows],
  );

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const parsed = rows.map((row) => {
    const cells = draft[row.studentId] ?? { ca1: '', ca2: '', exam: '' };
    const values = Object.fromEntries(
      COMPONENTS.map(({ key }) => [key, toNumber(cells[key])]),
    ) as Record<ScoreComponent, number | null | 'invalid'>;
    const invalid = COMPONENTS.filter(({ key }) => {
      const value = values[key];
      return value === 'invalid' || !isValidComponentScore(key, value);
    }).map(({ key }) => key);
    const numeric = {
      ca1: values.ca1 === 'invalid' ? null : values.ca1,
      ca2: values.ca2 === 'invalid' ? null : values.ca2,
      exam: values.exam === 'invalid' ? null : values.exam,
    };
    return {
      row,
      cells,
      numeric,
      invalid,
      result: invalid.length ? { total: null, grade: null } : computeResult(numeric),
    };
  });

  const invalidCount = parsed.reduce((sum, item) => sum + item.invalid.length, 0);
  const complete = parsed.filter((item) => item.result.total !== null).length;

  const save = async () => {
    setError(null);
    setServerCells(new Set());
    if (invalidCount > 0) {
      setError(
        `Fix the ${invalidCount} highlighted score(s) first. Each score must be a whole number within its maximum.`,
      );
      return;
    }
    setSaving(true);
    try {
      const result = await api.put<{ saved: number; complete: number }>(
        '/api/admin/results/sheet',
        {
          classId,
          subjectId,
          termId,
          rows: parsed.map((item) => ({ studentId: item.row.studentId, ...item.numeric })),
        },
      );
      toast.success(result.saved === 0 ? 'No changes to save' : `Saved ${result.saved} row(s)`, {
        description: `${result.complete} of ${rows.length} students have a complete score.`,
      });
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiError && caught.fieldErrors.length > 0) {
        const cells = new Set<string>();
        for (const fieldError of caught.fieldErrors) {
          const match = /^rows\.(\d+)\.(ca1|ca2|exam)$/.exec(fieldError.path);
          const item = match ? parsed[Number(match[1])] : undefined;
          if (item && match) cells.add(`${item.row.studentId}:${match[2]}`);
        }
        setServerCells(cells);
      }
      setError(toErrorMessage(caught));
    } finally {
      setSaving(false);
    }
  };

  const editable = canEdit && !published;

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
      {error ? (
        <InlineAlert tone="danger" title="Scores not saved">
          {error}
        </InlineAlert>
      ) : null}

      <div className="glass overflow-x-auto rounded-lg">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <caption className="sr-only">
            Score sheet. Tests are out of 20 and the exam is out of 60.
          </caption>
          <thead>
            <tr className="border-line border-b">
              <th scope="col" className="text-subtle px-4 py-3 text-xs font-semibold uppercase">
                Student
              </th>
              {COMPONENTS.map((component) => (
                <th
                  key={component.key}
                  scope="col"
                  className="text-subtle px-2 py-3 text-right text-xs font-semibold uppercase"
                >
                  {component.label}
                </th>
              ))}
              <th
                scope="col"
                className="text-subtle px-4 py-3 text-right text-xs font-semibold uppercase"
              >
                Total
              </th>
              <th
                scope="col"
                className="text-subtle px-4 py-3 text-right text-xs font-semibold uppercase"
              >
                Grade
              </th>
            </tr>
          </thead>
          <tbody>
            {parsed.map((item, index) => (
              <tr
                key={item.row.studentId}
                className="border-line hover:bg-glass-strong border-b last:border-b-0"
              >
                <th scope="row" className="px-4 py-2 font-normal">
                  <span className="text-fg block font-medium">{item.row.name}</span>
                  <span className="text-subtle text-xs tabular-nums">
                    {item.row.admissionNumber}
                  </span>
                </th>
                {COMPONENTS.map(({ key }) => {
                  const bad =
                    item.invalid.includes(key) || serverCells.has(`${item.row.studentId}:${key}`);
                  return (
                    <td key={key} className="px-2 py-2 text-right">
                      <input
                        aria-label={`${COMPONENTS.find((c) => c.key === key)?.label} for ${item.row.name}`}
                        aria-invalid={bad || undefined}
                        inputMode="numeric"
                        autoComplete="off"
                        readOnly={!editable}
                        value={item.cells[key]}
                        data-row={index}
                        onChange={(event) =>
                          setDraft((current) => ({
                            ...current,
                            [item.row.studentId]: {
                              ...(current[item.row.studentId] ?? { ca1: '', ca2: '', exam: '' }),
                              [key]: event.target.value,
                            },
                          }))
                        }
                        onKeyDown={(event) => {
                          // Enter moves down the column, like a spreadsheet.
                          if (event.key !== 'Enter') return;
                          event.preventDefault();
                          const next = document.querySelector<HTMLInputElement>(
                            `input[data-row="${index + 1}"][aria-label^="${COMPONENTS.find((c) => c.key === key)?.label}"]`,
                          );
                          next?.focus();
                        }}
                        className={cn(
                          'border-line-strong bg-canvas-raised text-fg w-16 rounded-md border px-2 py-2 text-right tabular-nums outline-none',
                          'focus-visible:border-accent focus-visible:ring-accent/40 focus-visible:ring-2',
                          bad && 'border-danger bg-danger-soft',
                          !editable && 'cursor-default opacity-80',
                        )}
                      />
                    </td>
                  );
                })}
                <td className="text-fg px-4 py-2 text-right font-semibold tabular-nums">
                  {item.result.total ?? '-'}
                </td>
                <td className="px-4 py-2 text-right font-semibold">
                  {item.result.grade ?? <span className="text-subtle font-normal">-</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-surface border-line-strong shadow-depth sticky bottom-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3">
        <p className="text-muted text-sm" aria-live="polite">
          {complete} of {rows.length} complete
          {dirty ? ' · unsaved changes' : ''}
          {invalidCount > 0 ? ` · ${invalidCount} to fix` : ''}
        </p>
        {editable ? (
          <Button onClick={() => void save()} loading={saving} disabled={!dirty && !saving}>
            <Save aria-hidden size={16} strokeWidth={1.75} /> Save scores
          </Button>
        ) : (
          <span className="text-subtle inline-flex items-center gap-1.5 text-sm">
            <Lock aria-hidden size={16} strokeWidth={1.75} /> Read only
          </span>
        )}
      </div>
    </div>
  );
};
