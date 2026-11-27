'use client';

import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Checkbox, Field } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api, ApiError, toErrorMessage } from '@/lib/client/api';

const MAX_BYTES = 8 * 1024 * 1024;

/**
 * Several photos in one go, sent one request at a time: a slow connection
 * loses at most the photo in flight, and the count shows how far it got.
 */
export const PhotoUploader = ({ albumId }: { albumId: string }) => {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const consentId = useId();
  const [consent, setConsent] = useState(false);
  const [consentError, setConsentError] = useState<string>();
  const [fileError, setFileError] = useState<string>();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [failures, setFailures] = useState<string[]>([]);

  const upload = async () => {
    setFileError(undefined);
    setConsentError(undefined);
    setFailures([]);
    const files = Array.from(input.current?.files ?? []);
    if (files.length === 0) {
      setFileError('Choose one or more photos first.');
      input.current?.focus();
      return;
    }
    if (!consent) {
      setConsentError('Confirm parental consent before uploading.');
      document.getElementById(consentId)?.focus();
      return;
    }
    const failed: string[] = [];
    let uploaded = 0;
    setProgress({ done: 0, total: files.length });
    for (const [position, file] of files.entries()) {
      if (file.size > MAX_BYTES) {
        failed.push(`${file.name}: over 8 MB. Export it smaller and try again.`);
      } else {
        const body = new FormData();
        body.set('file', file);
        body.set('consent', 'yes');
        try {
          await api.upload(`/api/admin/gallery/${albumId}/photos`, body);
          uploaded += 1;
        } catch (error) {
          const reason =
            error instanceof ApiError && error.byField.file ? error.byField.file : toErrorMessage(error);
          failed.push(`${file.name}: ${reason}`);
        }
      }
      setProgress({ done: position + 1, total: files.length });
    }
    setProgress(null);
    setFailures(failed);
    if (input.current) input.current.value = '';
    if (uploaded > 0) {
      toast.success(
        uploaded === 1 ? 'Photo added. Give it a description below.' : `${uploaded} photos added. Give each a description below.`,
      );
      router.refresh();
    } else if (failed.length > 0) {
      toast.error('No photos were added');
    }
  };

  const busy = progress !== null;

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-fg text-lg font-semibold">Add photos</h2>
      <Field
        id="gallery-files"
        label="Photos"
        hint="JPG, PNG or WebP, up to 8 MB each. Location data is removed automatically."
        error={fileError}
      >
        <input
          ref={input}
          id="gallery-files"
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          aria-invalid={Boolean(fileError) || undefined}
          aria-describedby={fileError ? 'gallery-files-hint gallery-files-error' : 'gallery-files-hint'}
          className="text-fg file:bg-glass-strong file:text-fg min-h-11 text-sm file:mr-3 file:min-h-11 file:rounded-md file:border-0 file:px-4 file:font-semibold"
        />
      </Field>
      <Checkbox
        id={consentId}
        checked={consent}
        onCheckedChange={(value) => {
          setConsent(value);
          if (value) setConsentError(undefined);
        }}
        error={consentError}
        label="The parents of every child in these photos have agreed to them being shown on the school website."
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={upload} loading={busy}>
          Upload
        </Button>
        <p role="status" aria-live="polite" className="text-muted text-sm tabular-nums">
          {progress ? `Uploading ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…` : ''}
        </p>
      </div>
      {failures.length > 0 ? (
        <InlineAlert tone="warning" title={`${failures.length} photo${failures.length === 1 ? '' : 's'} not added`}>
          <ul className="list-disc pl-5">
            {failures.map((failure) => (
              <li key={failure}>{failure}</li>
            ))}
          </ul>
        </InlineAlert>
      ) : null}
    </Card>
  );
};
