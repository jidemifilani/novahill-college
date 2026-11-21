'use client';

import { Download } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { CsvFileInput } from '@/components/admin/csv-file-input';
import { buttonClasses } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { ApiError, api, toErrorMessage } from '@/lib/client/api';

/** Recommendation 36: fill the class list in Excel, upload it here. */
export const ScoreImport = ({
  classId,
  subjectId,
  termId,
}: {
  classId: string;
  subjectId: string;
  termId: string;
}) => {
  const router = useRouter();
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const query = `classId=${classId}&subjectId=${subjectId}&termId=${termId}`;

  return (
    <Card className="mb-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-fg font-semibold">Working in Excel?</h2>
          <p className="text-muted text-sm">
            Download the class list, fill in the scores offline, then upload it. Blank cells stay
            blank.
          </p>
        </div>
        <a
          href={`/api/admin/results/sheet/template?${query}`}
          className={buttonClasses('secondary', 'sm')}
        >
          <Download aria-hidden size={16} strokeWidth={1.75} /> Download template
        </a>
      </div>
      <CsvFileInput
        id="score-file"
        label="Upload the filled-in template"
        hint={
          busy ? 'Uploading…' : 'Scores are checked first; nothing is saved if any row is wrong.'
        }
        onText={async (csv) => {
          setBusy(true);
          setProblems([]);
          try {
            const result = await api.post<{ saved: number }>('/api/admin/results/sheet/import', {
              classId,
              subjectId,
              termId,
              csv,
            });
            toast.success(`Scores saved for ${result.saved} students`);
            router.refresh();
          } catch (failure) {
            setProblems(
              failure instanceof ApiError && failure.fieldErrors.length
                ? failure.fieldErrors.map((entry) => entry.message)
                : [toErrorMessage(failure)],
            );
          } finally {
            setBusy(false);
          }
        }}
      />
      {problems.length > 0 ? (
        <InlineAlert tone="danger" title="Nothing was saved">
          <ul className="list-disc pl-4">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </InlineAlert>
      ) : null}
    </Card>
  );
};
