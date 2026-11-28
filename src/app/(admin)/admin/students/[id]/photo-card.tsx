'use client';

import { Camera } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';

import { ApiAction } from '@/components/admin/api-action';
import { StudentPhoto } from '@/components/admin/student-photo';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { ApiError, api, toErrorMessage } from '@/lib/client/api';

/**
 * The passport photograph on the record. Any JPEG, PNG or WebP is cropped to
 * passport shape on the server and stripped of location data.
 */
export const PhotoCard = ({
  studentId,
  name,
  src,
  canEdit,
}: {
  studentId: string;
  name: string;
  src: string | null;
  canEdit: boolean;
}) => {
  const router = useRouter();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set('file', file);
      await api.upload(`/api/admin/students/${studentId}/photo`, form);
      toast.success('Photo saved');
      router.refresh();
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.byField.file
          ? failure.byField.file
          : toErrorMessage(failure),
      );
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <Card as="section" aria-labelledby="photo-heading" className="flex flex-col gap-3">
      <h2 id="photo-heading" className="text-fg text-lg font-semibold">
        Passport photo
      </h2>
      <div className="flex items-start gap-4">
        <StudentPhoto src={src} name={name} size="md" />
        {canEdit ? (
          <div className="flex flex-col gap-2">
            <input
              ref={input}
              id={inputId}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label={`Choose a photo of ${name}`}
              tabIndex={-1}
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void upload(file);
              }}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={busy}
              onClick={() => input.current?.click()}
            >
              <Camera aria-hidden size={16} strokeWidth={1.75} />{' '}
              {src ? 'Replace photo' : 'Add photo'}
            </Button>
            {src ? (
              <ApiAction
                endpoint={`/api/admin/students/${studentId}/photo`}
                method="DELETE"
                success="Photo removed"
                variant="ghost"
                confirm={{
                  title: 'Remove this photo?',
                  description:
                    'The record and ID card show a blank space until a new photo is added.',
                  confirmLabel: 'Remove photo',
                  tone: 'danger',
                }}
              >
                Remove
              </ApiAction>
            ) : null}
            <p className="text-muted text-xs">JPEG, PNG or WebP up to 8 MB. Cropped to 3:4.</p>
          </div>
        ) : null}
      </div>
      {error ? (
        <InlineAlert tone="danger" title="Photo not saved">
          {error}
        </InlineAlert>
      ) : null}
    </Card>
  );
};
