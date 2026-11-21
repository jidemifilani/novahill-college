'use client';

import { Save } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { ApiError, api, toErrorMessage } from '@/lib/client/api';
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
};

const ALL = [...AFFECTIVE_TRAITS, ...PSYCHOMOTOR_SKILLS];

/** Remarks, ratings and attendance for a whole class, saved together. */
export const RemarksSheet = ({
  classId,
  termId,
  rows: initial,
  canTeacher,
  canPrincipal,
}: {
  classId: string;
  termId: string;
  rows: Row[];
  canTeacher: boolean;
  canPrincipal: boolean;
}) => {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [opened, setOpened] = useState<string>(
    initial.find((row) => row.daysOpened !== null)?.daysOpened?.toString() ?? '',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = (studentId: string, change: Partial<Row>) =>
    setRows((current) =>
      current.map((row) => (row.studentId === studentId ? { ...row, ...change } : row)),
    );

  const save = async () => {
    setBusy(true);
    setError(null);
    const daysOpened = opened === '' ? null : Number(opened);
    try {
      const result = await api.put<{ saved: number }>('/api/admin/results/remarks', {
        classId,
        termId,
        rows: rows.map((row) => ({
          studentId: row.studentId,
          teacherRemark: row.teacherRemark,
          principalRemark: row.principalRemark,
          ratings: row.ratings,
          daysOpened,
          daysPresent: row.daysPresent,
        })),
      });
      toast.success('Report cards saved', { description: `${result.saved} students updated.` });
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
                <span className="text-subtle text-sm tabular-nums">{row.admissionNumber}</span>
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
          <p className="text-muted text-sm">Nothing is saved until you press Save.</p>
          <Button loading={busy} onClick={() => void save()}>
            <Save aria-hidden size={16} strokeWidth={1.75} /> Save report cards
          </Button>
        </div>
      ) : null}
    </div>
  );
};
