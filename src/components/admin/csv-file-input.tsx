'use client';

import { useRef, useState } from 'react';

import { Field } from '@/components/ui/form';

/**
 * Reads a chosen CSV file as text in the browser. Excel's "CSV UTF-8" keeps
 * names like Ọlámídé intact; the plain "CSV" format can mangle them.
 */
export const CsvFileInput = ({
  id,
  label,
  hint,
  error,
  onText,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string | undefined;
  onText: (text: string, name: string) => void;
}) => {
  const input = useRef<HTMLInputElement>(null);
  const [readError, setReadError] = useState<string | undefined>();
  const problem = error ?? readError;
  return (
    <Field id={id} label={label} hint={hint} error={problem}>
      <input
        ref={input}
        id={id}
        type="file"
        aria-invalid={Boolean(problem) || undefined}
        aria-describedby={
          [hint ? `${id}-hint` : '', problem ? `${id}-error` : ''].filter(Boolean).join(' ') ||
          undefined
        }
        accept=".csv,text/csv"
        className="text-fg file:bg-glass-strong file:text-fg min-h-11 text-sm file:mr-3 file:min-h-11 file:rounded-md file:border-0 file:px-4 file:font-semibold"
        onChange={async (event) => {
          setReadError(undefined);
          const file = event.target.files?.[0];
          if (!file) return;
          if (file.size > 2_000_000) {
            setReadError('That file is over 2 MB. Split it into smaller files.');
            return;
          }
          if (!/\.csv$/i.test(file.name)) {
            setReadError('Save the spreadsheet as CSV first (File, Save as, CSV UTF-8).');
            return;
          }
          onText(await file.text(), file.name);
        }}
      />
    </Field>
  );
};
