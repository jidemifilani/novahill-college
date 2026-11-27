'use client';

import { Save } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { toast } from '@/components/ui/toast';
import { ApiError, api, toErrorMessage } from '@/lib/client/api';
import { BREAKS, PERIODS, SCHOOL_DAYS } from '@/lib/timetable';
import { cn } from '@/lib/utils';

type Cell = { subjectId: string; teacherId: string; label: string };
type Option = { id: string; name: string };

const key = (day: number, period: number) => `d${day}p${period}`;

const selectClass =
  'border-line-strong bg-canvas-raised text-fg w-full min-h-11 rounded-md border px-2 text-sm';

/** The week as a grid. Each period: a subject and its teacher, or a label such as Assembly. */
export const TimetableEditor = ({
  classId,
  initial,
  subjects,
  teachers,
  suggestedTeacher,
}: {
  classId: string;
  initial: Record<string, Cell>;
  subjects: Option[];
  teachers: Option[];
  suggestedTeacher: Record<string, string>;
}) => {
  const router = useRouter();
  const [cells, setCells] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [clashes, setClashes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const set = (cellKey: string, change: Partial<Cell>) =>
    setCells((current) => ({
      ...current,
      [cellKey]: { subjectId: '', teacherId: '', label: '', ...current[cellKey], ...change },
    }));

  const save = async () => {
    setBusy(true);
    setError(null);
    setClashes({});
    try {
      const slots = SCHOOL_DAYS.flatMap(([day]) =>
        PERIODS.map(({ period }) => {
          const cell = cells[key(day, period)];
          return {
            dayOfWeek: day,
            period,
            subjectId: cell?.subjectId ?? '',
            teacherId: cell?.teacherId ?? '',
            label: cell?.label ?? '',
          };
        }),
      );
      const result = await api.put<{ periods: number }>('/api/admin/timetable', { classId, slots });
      toast.success('Timetable saved', { description: `${result.periods} periods.` });
      router.refresh();
    } catch (failure) {
      if (failure instanceof ApiError && failure.fieldErrors.length) {
        setClashes(failure.byField);
        setError(failure.message);
      } else {
        setError(toErrorMessage(failure));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <InlineAlert tone="danger" title="Not saved">
          {error}
          {Object.values(clashes).length ? (
            <ul className="mt-1 list-disc pl-4">
              {Object.values(clashes).map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          ) : null}
        </InlineAlert>
      ) : null}
      <div className="glass overflow-x-auto rounded-lg">
        <table className="w-full min-w-[64rem] border-collapse text-left text-sm">
          <caption className="sr-only">
            Weekly timetable. Each cell has a subject and teacher.
          </caption>
          <thead>
            <tr className="border-line border-b">
              <th
                scope="col"
                className="text-subtle w-28 px-3 py-3 text-xs font-semibold uppercase"
              >
                Period
              </th>
              {SCHOOL_DAYS.map(([day, name]) => (
                <th
                  key={day}
                  scope="col"
                  className="text-subtle px-3 py-3 text-xs font-semibold uppercase"
                >
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERIODS.map(({ period, starts, ends }) => {
              const breakAfter = BREAKS.find((entry) => entry.after === period);
              return [
                <tr key={period} className="border-line border-b align-top">
                  <th scope="row" className="text-fg px-3 py-2 font-medium">
                    {period}
                    <span className="text-subtle block text-xs font-normal tabular-nums">
                      {starts}–{ends}
                    </span>
                  </th>
                  {SCHOOL_DAYS.map(([day, dayName]) => {
                    const cellKey = key(day, period);
                    const cell = cells[cellKey];
                    return (
                      <td
                        key={cellKey}
                        className={cn('px-2 py-2', clashes[cellKey] && 'bg-danger-soft')}
                      >
                        <div className="flex flex-col gap-1">
                          <select
                            aria-label={`${dayName} period ${period} subject`}
                            className={selectClass}
                            value={cell?.subjectId ?? ''}
                            onChange={(event) =>
                              set(cellKey, {
                                subjectId: event.target.value,
                                teacherId:
                                  cell?.teacherId || suggestedTeacher[event.target.value] || '',
                                label: '',
                              })
                            }
                          >
                            <option value="">Free</option>
                            {subjects.map((subject) => (
                              <option key={subject.id} value={subject.id}>
                                {subject.name}
                              </option>
                            ))}
                          </select>
                          {cell?.subjectId ? (
                            <select
                              aria-label={`${dayName} period ${period} teacher`}
                              className={selectClass}
                              value={cell.teacherId}
                              onChange={(event) => set(cellKey, { teacherId: event.target.value })}
                            >
                              <option value="">No teacher</option>
                              {teachers.map((teacher) => (
                                <option key={teacher.id} value={teacher.id}>
                                  {teacher.name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              aria-label={`${dayName} period ${period} label`}
                              placeholder="Label, e.g. Assembly"
                              className={selectClass}
                              value={cell?.label ?? ''}
                              maxLength={40}
                              onChange={(event) => set(cellKey, { label: event.target.value })}
                            />
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>,
                breakAfter ? (
                  <tr key={`break-${period}`} className="border-line bg-glass-strong border-b">
                    <th
                      scope="row"
                      className="text-subtle px-3 py-1.5 text-xs font-normal tabular-nums"
                    >
                      {breakAfter.starts}–{breakAfter.ends}
                    </th>
                    <td
                      colSpan={5}
                      className="text-muted px-3 py-1.5 text-xs font-semibold tracking-wide uppercase"
                    >
                      {breakAfter.label}
                    </td>
                  </tr>
                ) : null,
              ];
            })}
          </tbody>
        </table>
      </div>
      <div>
        <Button loading={busy} onClick={() => void save()}>
          <Save aria-hidden size={16} strokeWidth={1.75} /> Save timetable
        </Button>
      </div>
    </div>
  );
};
