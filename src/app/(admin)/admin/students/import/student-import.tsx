'use client';

import { CheckCircle2, FileWarning, Upload } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { CsvFileInput } from '@/components/admin/csv-file-input';
import { ExportLink } from '@/components/admin/list-tools';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { ApiError, api, toErrorMessage } from '@/lib/client/api';

type Preview = {
  rows: { line: number; name: string; className: string; errors: string[] }[];
  valid: number;
  invalid: number;
};

/** Check first, then import: nothing is written while any row has a problem. */
export const StudentImport = () => {
  const router = useRouter();
  const [csv, setCsv] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<'check' | 'import' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const check = async (text: string) => {
    setBusy('check');
    setError(null);
    setPreview(null);
    try {
      setPreview(await api.post<Preview>('/api/admin/students/import/preview', { csv: text }));
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.fieldErrors[0]
          ? failure.fieldErrors[0].message
          : toErrorMessage(failure),
      );
    } finally {
      setBusy(null);
    }
  };

  const runImport = async () => {
    if (!csv) return;
    setBusy('import');
    try {
      const result = await api.post<{ imported: number; first: string; last: string }>(
        '/api/admin/students/import',
        { csv },
      );
      toast.success(`${result.imported} students imported`, {
        description: `Admission numbers ${result.first} to ${result.last}.`,
      });
      router.push('/admin/students');
      router.refresh();
    } catch (failure) {
      toast.error('Nothing was imported', { description: toErrorMessage(failure) });
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-fg text-lg font-semibold">1. Fill in the template</h2>
          <ExportLink href="/api/admin/students/import/template" label="Download template" />
        </div>
        <p className="text-muted text-sm">
          One row per student. Dates can be written 14/03/2015. Class names must match the classes
          set up in Classes &amp; subjects, for example JSS 1 Gold. Save it as CSV UTF-8.
        </p>
        <h2 className="text-fg text-lg font-semibold">2. Check the file</h2>
        <CsvFileInput
          id="import-file"
          label="CSV file"
          hint="Checking writes nothing."
          onText={(text, name) => {
            setCsv(text);
            setFileName(name);
            void check(text);
          }}
        />
        {busy === 'check' ? <p className="text-muted text-sm">Checking {fileName}…</p> : null}
        {error ? (
          <InlineAlert tone="danger" title="The file could not be read">
            {error}
          </InlineAlert>
        ) : null}
      </Card>

      {preview ? (
        <>
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="success">{preview.valid} ready</Badge>
              {preview.invalid > 0 ? (
                <Badge tone="danger">{preview.invalid} need fixing</Badge>
              ) : null}
            </div>
            {preview.invalid === 0 ? (
              <Button loading={busy === 'import'} onClick={() => void runImport()}>
                <Upload aria-hidden size={16} strokeWidth={1.75} /> Import {preview.valid} students
              </Button>
            ) : (
              <p className="text-muted text-sm">
                Fix the rows below in the spreadsheet, then check again.
              </p>
            )}
          </Card>
          <Table caption="Rows in the file and any problems">
            <thead>
              <tr>
                <Th>Line</Th>
                <Th>Student</Th>
                <Th>Class</Th>
                <Th>Check</Th>
              </tr>
            </thead>
            <tbody>
              {[...preview.rows]
                .sort((a, b) => b.errors.length - a.errors.length || a.line - b.line)
                .map((row) => (
                  <Tr key={row.line}>
                    <Td className="text-muted tabular-nums">{row.line}</Td>
                    <Td>{row.name}</Td>
                    <Td className="text-muted">{row.className}</Td>
                    <Td>
                      {row.errors.length === 0 ? (
                        <span className="text-success inline-flex items-center gap-1.5 text-sm">
                          <CheckCircle2 aria-hidden size={16} strokeWidth={1.75} /> Ready
                        </span>
                      ) : (
                        <span className="text-danger inline-flex items-start gap-1.5 text-sm">
                          <FileWarning
                            aria-hidden
                            size={16}
                            strokeWidth={1.75}
                            className="mt-0.5 shrink-0"
                          />
                          {row.errors.join(' ')}
                        </span>
                      )}
                    </Td>
                  </Tr>
                ))}
            </tbody>
          </Table>
        </>
      ) : null}
    </div>
  );
};
