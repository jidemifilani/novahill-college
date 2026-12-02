'use client';

import { CalendarCheck, FileUp, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { ApiError, api, toErrorMessage } from '@/lib/client/api';

/** One "Book" button per assessment session. */
export const BookSlotButton = ({ slotId, label }: { slotId: string; label: string }) => {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      variant="secondary"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await api.post('/api/public/applicant/book', { slotId });
          toast.success('Assessment booked', { description: label });
          router.refresh();
        } catch (error) {
          toast.error('Not booked', { description: toErrorMessage(error) });
        } finally {
          setBusy(false);
        }
      }}
    >
      <CalendarCheck aria-hidden size={16} strokeWidth={1.75} /> Book this session
    </Button>
  );
};

const PURPOSES = [
  ['birth_certificate', 'Birth certificate'],
  ['last_report', 'Latest school report'],
  ['passport_photo', 'Passport photograph'],
  ['other', 'Other document'],
] as const;

/**
 * Upload with real progress feedback. The server checks the file's type from
 * its content, so the accept attribute is only a convenience.
 */
export const DocumentUpload = () => {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [purpose, setPurpose] = useState<string>('birth_certificate');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(undefined);
    const file = input.current?.files?.[0];
    if (!file) {
      setError('Choose a file first.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError('That file is over 3 MB. Take a smaller photo or scan at a lower resolution.');
      return;
    }
    setBusy(true);
    const body = new FormData();
    body.set('purpose', purpose);
    body.set('file', file);
    try {
      await api.upload('/api/public/applicant/documents', body);
      toast.success('Document uploaded');
      if (input.current) input.current.value = '';
      router.refresh();
    } catch (failure) {
      if (failure instanceof ApiError && (failure.byField.file || failure.byField.purpose)) {
        setError(failure.byField.file ?? failure.byField.purpose);
      } else {
        setError(toErrorMessage(failure));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      className="grid items-end gap-3 sm:grid-cols-[14rem_1fr_auto]"
    >
      <Field id="doc-purpose" label="Document">
        <Select value={purpose} onChange={(event) => setPurpose(event.target.value)}>
          {PURPOSES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="doc-file" label="File" hint="PDF, JPG, PNG or WebP, up to 3 MB" error={error}>
        <input
          ref={input}
          id="doc-file"
          type="file"
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? 'doc-file-hint doc-file-error' : 'doc-file-hint'}
          accept="application/pdf,image/jpeg,image/png,image/webp"
          className="text-fg file:bg-glass-strong file:text-fg min-h-11 text-sm file:mr-3 file:min-h-11 file:rounded-md file:border-0 file:px-4 file:font-semibold"
        />
      </Field>
      <Button type="submit" loading={busy}>
        <FileUp aria-hidden size={16} strokeWidth={1.75} /> Upload
      </Button>
    </form>
  );
};

export const RemoveDocumentButton = ({ fileId, name }: { fileId: string; name: string }) => {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      loading={busy}
      aria-label={`Remove ${name}`}
      onClick={async () => {
        setBusy(true);
        try {
          await api.delete(`/api/public/applicant/documents/${fileId}`);
          toast.success('Document removed');
          router.refresh();
        } catch (error) {
          toast.error('Not removed', { description: toErrorMessage(error) });
          setBusy(false);
        }
      }}
    >
      <Trash2 aria-hidden size={16} strokeWidth={1.75} />
    </Button>
  );
};

/** Accepting an offer when there is no acceptance fee. */
export const AcceptOfferButton = () => {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await api.post('/api/public/applicant/accept');
          toast.success('Offer accepted', { description: 'We look forward to welcoming you.' });
          router.refresh();
        } catch (error) {
          toast.error('Not accepted', { description: toErrorMessage(error) });
          setBusy(false);
        }
      }}
    >
      Accept the offer
    </Button>
  );
};
