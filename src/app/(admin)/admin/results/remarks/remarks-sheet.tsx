'use client';

import { CalendarCheck, Save } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { ApiError, api, toErrorMessage } from '@/lib/client/api';
import { remarkIdeas } from '@/lib/remark-ideas';
import { AFFECTIVE_TRAITS, PSYCHOMOTOR_SKILLS, RATING_LABEL } from '@/lib/report-ratings';

type Row = {
  studentId: string;
  name: string;
  admissionNumber: string;
  teacherRemark: string;
  principalRemark: string;
  ratings: Record<string, number | null>;
  daysOpened: number | null;
  daysPresent: number | null;
  average: number | null;
  registerPresent: number | null;
};

const ALL = [...AFFECTIVE_TRAITS, ...PSYCHOMOTOR_SKILLS];

/** What a save sends for one student; the rest of the row is only shown. */
const content = (row: Row) =>
  JSON.stringify([row.teacherRemark, row.principalRemark, row.ratings, row.daysPresent]);

/** Tap one to start from it. Shown only while the box is empty, so nothing is lost. */
const Ideas = ({
  ideas,
  name,
  onPick,
}: {
  ideas: string[];
  name: string;
  onPick: (text: string) => void;
}) =>
  ideas.length === 0 ? null : (
    <div role="group" aria-label={`Suggested remarks for ${name}`} className="flex flex-wrap gap-2">
      {ideas.map((idea) => (
        <button
          key={idea}
          type="button"
          onClick={() => onPick(idea)}
          className="border-line-strong text-fg hover:bg-accent-soft focus-visible:ring-accent press min-h-11 rounded-md border px-3 py-1.5 text-left text-sm outline-none focus-visible:ring-2"
        >
          {idea}
        </button>
      ))}
    </div>
  );

/**
 * Remarks, ratings and attendance for a whole class. Only the students that
 * were changed are sent, so two people can work on one class.
 */
export const RemarksSheet = ({
  classId,
  termId,
  rows: initial,
  canTeacher,
  canPrincipal,
  registerOpened,
}: {
  classId: string;
  termId: string;
  rows: Row[];
  canTeacher: boolean;
  canPrincipal: boolean;
  registerOpened: number;
}) => {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [stored, setStored] = useState(
    () => new Map(initial.map((row) => [row.studentId, content(row)])),
  );
  const [storedOpened, setStoredOpened] = useState<string>(
    initial.find((row) => row.daysOpened !== null)?.daysOpened?.toString() ?? '',
  );
  const [opened, setOpened] = useState(storedOpened);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = (studentId: string, change: Partial<Row>) =>
    setRows((current) =>
      current.map((row) => (row.studentId === studentId ? { ...row, ...change } : row)),
    );

  // The number of days applies to everyone, so changing it changes every row.
  const changed = rows.filter(
    (row) => opened !== storedOpened || stored.get(row.studentId) !== content(row),
  );
  const dirty = changed.length > 0;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  /** Days opened and present, as the daily register has them. Typed figures are replaced. */
  const fillFromRegister = () => {
    const before = { rows, opened };
    setOpened(String(registerOpened));
    setRows((current) =>
      current.map((row) =>
        row.registerPresent === null ? row : { ...row, daysPresent: row.registerPresent },
      ),
    );
    toast.success('Filled in from the register', {
      description: 'Check the figures, then save.',
      action: {
        label: 'Undo',
        onClick: () => {
          setRows(before.rows);
          setOpened(before.opened);
        },
      },
    });
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    const daysOpened = opened === '' ? null : Number(opened);
    try {
      const result = await api.put<{ saved: number }>('/api/admin/results/remarks', {
        classId,
        termId,
        rows: changed.map((row) => ({
          studentId: row.studentId,
          teacherRemark: row.teacherRemark,
          principalRemark: row.principalRemark,
          ratings: row.ratings,
          daysOpened,
          daysPresent: row.daysPresent,
        })),
      });
      setStored(new Map(rows.map((row) => [row.studentId, content(row)])));
      setStoredOpened(opened);
      toast.success('Report cards saved', {
        description: `${result.saved} ${result.saved === 1 ? 'student' : 'students'} updated.`,
      });
      router.refresh();
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.fieldErrors.length
          ? 'Some days-present figures are higher than the days the school opened. Check them and save again.'
          : toErrorMessage(failure),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <InlineAlert tone="danger" title="Not saved">
          {error}
        </InlineAlert>
      ) : null}
      {canTeacher ? (
        <Card className="flex flex-wrap items-end gap-4">
          <Field id="days-opened" label="Days the school opened this term" className="max-w-xs">
            <Input
              type="number"
              inputMode="numeric"
              value={opened}
              onChange={(event) => setOpened(event.target.value)}
            />
          </Field>
          {registerOpened > 0 ? (
            <Button type="button" variant="secondary" onClick={fillFromRegister}>
              <CalendarCheck aria-hidden size={16} strokeWidth={1.75} /> Fill from the register
            </Button>
          ) : null}
          <p className="text-muted max-w-md text-sm">
            Applies to every student. Ratings run from 1 (needs attention) to 5 (excellent).
          </p>
        </Card>
      ) : null}
      <ul className="flex flex-col gap-3">
        {rows.map((row) => (
          <li key={row.studentId}>
            <Card
              as="section"
              aria-labelledby={`student-${row.studentId}`}
              className="flex flex-col gap-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id={`student-${row.studentId}`} className="text-fg font-semibold">
                  {row.name}
                </h2>
                <span className="text-subtle text-sm tabular-nums">
                  {row.average === null ? '' : `Average ${row.average} · `}
                  {row.admissionNumber}
                </span>
              </div>
              <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
                <div className="flex flex-col gap-3">
                  <Field id={`teacher-${row.studentId}`} label="Form teacher's remark">
                    <Textarea
                      rows={2}
                      value={row.teacherRemark}
                      disabled={!canTeacher}
                      maxLength={600}
                      onChange={(event) =>
                        update(row.studentId, { teacherRemark: event.target.value })
                      }
                    />
                  </Field>
                  {canTeacher && !row.teacherRemark ? (
                    <Ideas
                      name={row.name}
                      ideas={remarkIdeas(row.average, 'teacher')}
                      onPick={(teacherRemark) => update(row.studentId, { teacherRemark })}
                    />
                  ) : null}
                  <Field id={`principal-${row.studentId}`} label="Principal's remark">
                    <Textarea
                      rows={2}
                      value={row.principalRemark}
                      disabled={!canPrincipal}
                      maxLength={600}
                      onChange={(event) =>
                        update(row.studentId, { principalRemark: event.target.value })
                      }
                    />
                  </Field>
                  {canPrincipal && !row.principalRemark ? (
                    <Ideas
                      name={row.name}
                      ideas={remarkIdeas(row.average, 'principal')}
                      onPick={(principalRemark) => update(row.studentId, { principalRemark })}
                    />
                  ) : null}
                  <Field
                    id={`present-${row.studentId}`}
                    label="Days present"
                    className="max-w-[10rem]"
                  >
                    <Input
                      type="number"
                      inputMode="numeric"
                      disabled={!canTeacher}
                      value={row.daysPresent ?? ''}
                      onChange={(event) =>
                        update(row.studentId, {
                          daysPresent:
                            event.target.value === '' ? null : Number(event.target.value),
                        })
                      }
                    />
                  </Field>
                </div>
                <fieldset className="grid grid-cols-2 gap-x-3 gap-y-2" disabled={!canTeacher}>
                  <legend className="text-fg mb-1 text-sm font-medium">Conduct and skills</legend>
                  {ALL.map(([key, label]) => (
                    <label key={key} className="flex flex-col gap-1 text-xs">
                      <span className="text-muted">{label}</span>
                      <Select
                        value={row.ratings[key]?.toString() ?? ''}
                        onChange={(event) =>
                          update(row.studentId, {
                            ratings: {
                              ...row.ratings,
                              [key]: event.target.value === '' ? null : Number(event.target.value),
                            },
                          })
                        }
                      >
                        <option value="">-</option>
                        {[5, 4, 3, 2, 1].map((value) => (
                          <option key={value} value={value}>
                            {value} {RATING_LABEL[value]}
                          </option>
                        ))}
                      </Select>
                    </label>
                  ))}
                </fieldset>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      {canTeacher || canPrincipal ? (
        <div className="glass-strong bg-canvas/95 shadow-depth sticky bottom-3 z-20 flex items-center justify-between gap-3 rounded-xl px-4 py-3">
          <p className="text-muted text-sm" role="status">
            {dirty
              ? `${changed.length} ${changed.length === 1 ? 'student' : 'students'} to save`
              : 'Everything is saved'}
          </p>
          <Button loading={busy} disabled={!dirty && !busy} onClick={() => void save()}>
            <Save aria-hidden size={16} strokeWidth={1.75} /> Save report cards
          </Button>
        </div>
      ) : null}
    </div>
  );
};
