'use client';

import { CheckCheck, Save } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { toast } from '@/components/ui/toast';
import { api, toErrorMessage } from '@/lib/client/api';
import { cn } from '@/lib/utils';

type Status = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

const OPTIONS: { value: Status; label: string; tone: string }[] = [
  {
    value: 'PRESENT',
    label: 'Present',
    tone: 'has-[:checked]:bg-success-soft has-[:checked]:text-success',
  },
  {
    value: 'LATE',
    label: 'Late',
    tone: 'has-[:checked]:bg-warning-soft has-[:checked]:text-warning',
  },
  {
    value: 'ABSENT',
    label: 'Absent',
    tone: 'has-[:checked]:bg-danger-soft has-[:checked]:text-danger',
  },
  {
    value: 'EXCUSED',
    label: 'Excused',
    tone: 'has-[:checked]:bg-glass-strong has-[:checked]:text-fg',
  },
];

type Row = {
  studentId: string;
  name: string;
  admissionNumber: string;
  status: Status | null;
  note: string;
};

/** One radio group per student: the register works fully from the keyboard. */
export const RegisterForm = ({
  classId,
  date,
  rows: initial,
  editable,
}: {
  classId: string;
  date: string;
  rows: Row[];
  editable: boolean;
}) => {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [busy, setBusy] = useState(false);
  const unmarked = rows.filter((row) => !row.status).length;

  const save = async () => {
    setBusy(true);
    try {
      const result = await api.put<{
        PRESENT: number;
        ABSENT: number;
        LATE: number;
        isToday: boolean;
      }>('/api/admin/attendance', {
        classId,
        date,
        marks: rows
          .filter((row) => row.status)
          .map((row) => ({ studentId: row.studentId, status: row.status, note: row.note })),
      });
      toast.success('Register saved', {
        description:
          result.ABSENT > 0 && result.isToday
            ? `${result.ABSENT} absent: their families are being told now.`
            : `${result.PRESENT + result.LATE} present.`,
      });
      router.refresh();
    } catch (error) {
      toast.error('Register not saved', { description: toErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {!editable ? (
        <InlineAlert tone="info" title="Read only" live={false}>
          This register can no longer be changed here.
        </InlineAlert>
      ) : null}
      <ul className="glass flex flex-col rounded-lg">
        {rows.map((row) => (
          <li
            key={row.studentId}
            className="border-line flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5 last:border-b-0"
          >
            <span className="flex min-w-0 flex-col">
              <span className="text-fg font-medium">{row.name}</span>
              <span className="text-subtle text-xs tabular-nums">{row.admissionNumber}</span>
            </span>
            <fieldset className="flex flex-wrap gap-1" disabled={!editable}>
              <legend className="sr-only">Attendance for {row.name}</legend>
              {OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className={cn(
                    'border-line text-muted focus-within:ring-accent inline-flex min-h-11 cursor-pointer items-center rounded-md border px-3 text-sm font-medium focus-within:ring-2',
                    option.tone,
                  )}
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name={`mark-${row.studentId}`}
                    value={option.value}
                    checked={row.status === option.value}
                    onChange={() =>
                      setRows((current) =>
                        current.map((entry) =>
                          entry.studentId === row.studentId
                            ? { ...entry, status: option.value }
                            : entry,
                        ),
                      )
                    }
                  />
                  {option.label}
                </label>
              ))}
            </fieldset>
          </li>
        ))}
      </ul>
      {editable ? (
        <div className="glass-strong bg-canvas/95 shadow-depth sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3">
          <Button
            variant="secondary"
            onClick={() =>
              setRows((current) =>
                current.map((row) => ({ ...row, status: row.status ?? 'PRESENT' })),
              )
            }
          >
            <CheckCheck aria-hidden size={16} strokeWidth={1.75} /> Mark the rest present
          </Button>
          <div className="flex items-center gap-3">
            <span className="text-muted text-sm" aria-live="polite">
              {unmarked === 0 ? 'Everyone is marked.' : `${unmarked} not marked yet.`}
            </span>
            <Button
              loading={busy}
              disabled={rows.length - unmarked === 0}
              onClick={() => void save()}
            >
              <Save aria-hidden size={16} strokeWidth={1.75} /> Save register
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
};
