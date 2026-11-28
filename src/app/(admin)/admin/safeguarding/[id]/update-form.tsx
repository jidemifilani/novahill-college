'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Field, Select, Textarea } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { ApiError, api, toErrorMessage } from '@/lib/client/api';
import { CONCERN_STATUS_LABEL } from '@/lib/labels';
import { CONCERN_STATUS_VALUES } from '@/lib/validation/values';

export const ConcernUpdateForm = ({
  id,
  status: initialStatus,
  notes: initialNotes,
}: {
  id: string;
  status: (typeof CONCERN_STATUS_VALUES)[number];
  notes: string;
}) => {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [notes, setNotes] = useState(initialNotes);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api.patch(`/api/admin/safeguarding/${id}`, { status, actionNotes: notes });
      toast.success('Saved');
      router.refresh();
    } catch (failure) {
      if (failure instanceof ApiError && failure.fieldErrors.length > 0) setFields(failure.byField);
      else setError(toErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      {error ? (
        <InlineAlert tone="danger" title="Not saved">
          {error}
        </InlineAlert>
      ) : null}
      <Field id="concern-status" label="Status" error={fields.status}>
        <Select value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>
          {CONCERN_STATUS_VALUES.map((value) => (
            <option key={value} value={value}>
              {CONCERN_STATUS_LABEL[value]}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        id="concern-notes"
        label="Record of action"
        hint="Dated notes: who you spoke to, what was decided, any referral made."
        error={fields.actionNotes}
      >
        <Textarea rows={10} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </Field>
      <div>
        <Button type="submit" loading={busy}>
          Save
        </Button>
      </div>
    </form>
  );
};
