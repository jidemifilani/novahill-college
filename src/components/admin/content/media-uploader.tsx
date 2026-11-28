'use client';

import { useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { api, ApiError, toErrorMessage } from '@/lib/client/api';

export type LibraryImage = {
  /** "media:<id>" or "builtin:<key>". */
  ref: string;
  src: string;
  alt: string;
  credit: string | null;
  group: 'media' | 'builtin';
};

type Uploaded = { id: string; src: string; altText: string; credit: string | null };

/**
 * Adds one picture to the media library: the file, a description for screen
 * readers, an optional credit, and the consent check for pictures of
 * students. Used on the Media library page and inside the photo picker.
 */
export const MediaUploader = ({ onUploaded }: { onUploaded: (image: LibraryImage) => void }) => {
  const prefix = useId();
  const file = useRef<HTMLInputElement>(null);
  const [altText, setAltText] = useState('');
  const [credit, setCredit] = useState('');
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const upload = async () => {
    const chosen = file.current?.files?.[0];
    const problems: Record<string, string> = {};
    if (!chosen) problems.file = 'Choose a picture first.';
    else if (chosen.size > 8 * 1024 * 1024)
      problems.file = 'That picture is over 8 MB. Export it smaller.';
    if (altText.trim().length < 5)
      problems.altText = 'Describe the picture in at least 5 characters.';
    if (!consent) problems.consent = 'Confirm before uploading.';
    setErrors(problems);
    if (Object.keys(problems).length > 0 || !chosen) return;

    const body = new FormData();
    body.set('file', chosen);
    body.set('altText', altText.trim());
    body.set('credit', credit.trim());
    body.set('consent', 'yes');
    setBusy(true);
    try {
      const item = await api.upload<Uploaded>('/api/admin/media', body);
      toast.success('Picture added to the media library');
      onUploaded({
        ref: `media:${item.id}`,
        src: item.src,
        alt: item.altText,
        credit: item.credit,
        group: 'media',
      });
      setAltText('');
      setCredit('');
      setConsent(false);
      if (file.current) file.current.value = '';
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.byField).length > 0) {
        setErrors(error.byField);
      } else {
        toast.error('Picture not added', { description: toErrorMessage(error) });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Field
        id={`${prefix}-file`}
        label="Picture"
        hint="JPG, PNG or WebP, up to 8 MB. Location data is removed."
        error={errors.file}
      >
        <input
          ref={file}
          id={`${prefix}-file`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          aria-describedby={`${prefix}-file-hint${errors.file ? ` ${prefix}-file-error` : ''}`}
          className="text-fg file:bg-glass-strong file:text-fg min-h-11 text-sm file:mr-3 file:min-h-11 file:rounded-md file:border-0 file:px-4 file:font-semibold"
        />
      </Field>
      <Field
        id={`${prefix}-alt`}
        label="Description"
        required
        hint="What a blind visitor needs to know, e.g. “Students in the chemistry lab”."
        error={errors.altText}
      >
        <Input
          value={altText}
          onChange={(event) => setAltText(event.target.value)}
          maxLength={200}
        />
      </Field>
      <Field
        id={`${prefix}-credit`}
        label="Credit"
        hint="Optional. For pictures the school did not take."
        error={errors.credit}
      >
        <Input value={credit} onChange={(event) => setCredit(event.target.value)} maxLength={200} />
      </Field>
      <Checkbox
        id={`${prefix}-consent`}
        checked={consent}
        onCheckedChange={setConsent}
        error={errors.consent}
        label="This picture shows no students, or their parents have agreed to it being on the website."
      />
      <div>
        <Button type="button" onClick={upload} loading={busy}>
          Upload picture
        </Button>
      </div>
    </div>
  );
};

/** Optimised thumbnail URL for a library picture (next/image's resizer). */
export const thumbnail = (src: string, width = 384) =>
  `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=75`;
