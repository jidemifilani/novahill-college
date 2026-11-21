'use client';

import { ArrowUpRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Checkbox, Select } from '@/components/ui/form';
import { Badge, Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api, toErrorMessage } from '@/lib/client/api';

type ClassRow = {
  classId: string;
  className: string;
  nextLevelLabel: string | null;
  students: { id: string; name: string; admissionNumber: string }[];
  suggestion: string | null;
  options: { id: string; name: string }[];
};

/** Choose where each class goes, hold anyone back, then run it in one go. */
export const PromotionForm = ({ label, classes }: { label: string; classes: ClassRow[] }) => {
  const router = useRouter();
  const [targets, setTargets] = useState<Record<string, string>>(() =>
    Object.fromEntries(classes.map((row) => [row.classId, row.suggestion ?? 'STAY'])),
  );
  const [repeaters, setRepeaters] = useState<Set<string>>(new Set());

  const summary = useMemo(() => {
    let promoted = 0;
    let graduated = 0;
    let staying = 0;
    for (const row of classes) {
      const target = targets[row.classId];
      for (const student of row.students) {
        if (target === 'STAY' || repeaters.has(student.id)) staying += 1;
        else if (target === 'GRADUATE') graduated += 1;
        else promoted += 1;
      }
    }
    return { promoted, graduated, staying };
  }, [classes, targets, repeaters]);

  const unresolved = classes.filter((row) => row.students.length > 0 && !targets[row.classId]);

  const run = async () => {
    try {
      const result = await api.post<{ promoted: number; graduated: number }>(
        '/api/admin/students/promote',
        {
          label,
          mappings: classes.map((row) => ({
            classId: row.classId,
            target: targets[row.classId] ?? 'STAY',
          })),
          repeaters: [...repeaters],
        },
      );
      toast.success('Promotion complete', {
        description: `${result.promoted} moved up, ${result.graduated} graduated.`,
      });
      router.refresh();
      return true;
    } catch (error) {
      toast.error('Promotion not run', { description: toErrorMessage(error) });
      return false;
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {classes.map((row) => (
          <li key={row.classId}>
            <Card className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-fg font-semibold">{row.className}</h2>
                  <Badge tone="neutral">{row.students.length} students</Badge>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <ArrowUpRight aria-hidden size={16} strokeWidth={1.75} className="text-muted" />
                  <span className="sr-only">Destination for {row.className}</span>
                  <Select
                    value={targets[row.classId] ?? 'STAY'}
                    onChange={(event) =>
                      setTargets((current) => ({ ...current, [row.classId]: event.target.value }))
                    }
                    className="min-w-56"
                  >
                    {row.nextLevelLabel === null ? (
                      <option value="GRADUATE">Graduate</option>
                    ) : null}
                    {row.options.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.name}
                      </option>
                    ))}
                    <option value="STAY">Stay in {row.className}</option>
                  </Select>
                </label>
              </div>
              {row.students.length > 0 ? (
                <details className="group">
                  <summary className="text-accent-text min-h-11 cursor-pointer py-2 text-sm font-medium">
                    Hold anyone back?{' '}
                    {row.students.filter((student) => repeaters.has(student.id)).length > 0
                      ? `(${row.students.filter((student) => repeaters.has(student.id)).length} repeating)`
                      : ''}
                  </summary>
                  <div className="grid gap-2 pt-2 sm:grid-cols-2 lg:grid-cols-3">
                    {row.students.map((student) => (
                      <Checkbox
                        key={student.id}
                        id={`repeat-${student.id}`}
                        label={`${student.name} (${student.admissionNumber})`}
                        checked={repeaters.has(student.id)}
                        onCheckedChange={(checked) =>
                          setRepeaters((current) => {
                            const next = new Set(current);
                            if (checked) next.add(student.id);
                            else next.delete(student.id);
                            return next;
                          })
                        }
                      />
                    ))}
                  </div>
                </details>
              ) : null}
            </Card>
          </li>
        ))}
      </ul>
      <div className="glass-strong bg-canvas/95 shadow-depth sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3">
        <p className="text-fg text-sm">
          <strong>{summary.promoted}</strong> move up · <strong>{summary.graduated}</strong>{' '}
          graduate · <strong>{summary.staying}</strong> stay
        </p>
        <ConfirmDialog
          trigger={
            <Button disabled={unresolved.length > 0 || summary.promoted + summary.graduated === 0}>
              Run promotion
            </Button>
          }
          title={`Run "${label}"?`}
          description={`${summary.promoted} students move up and ${summary.graduated} graduate. Graduates leave the portal. You can undo this straight afterwards if something is wrong.`}
          confirmLabel="Run promotion"
          tone="primary"
          onConfirm={run}
        />
      </div>
    </div>
  );
};
