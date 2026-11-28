'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { ApiAction } from '@/components/admin/api-action';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { Badge, Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api, ApiError, toErrorMessage } from '@/lib/client/api';

type Photo = {
  id: string;
  fileId: string;
  altText: string;
  caption: string | null;
  credit: string | null;
  width: number;
  height: number;
};

/** One photo: describe it for screen readers, caption it, make it the cover or remove it. */
export const PhotoCard = ({
  photo,
  position,
  isCover,
}: {
  photo: Photo;
  position: number;
  isCover: boolean;
}) => {
  const router = useRouter();
  const [altText, setAltText] = useState(photo.altText);
  const [caption, setCaption] = useState(photo.caption ?? '');
  const [credit, setCredit] = useState(photo.credit ?? '');
  const [errors, setErrors] = useState<{ altText?: string; caption?: string; credit?: string }>({});
  const [saving, setSaving] = useState(false);
  const dirty =
    altText !== photo.altText ||
    caption !== (photo.caption ?? '') ||
    credit !== (photo.credit ?? '');
  const prefix = `photo-${photo.id}`;

  const save = async () => {
    setErrors({});
    setSaving(true);
    try {
      await api.patch(`/api/admin/gallery/photos/${photo.id}`, { altText, caption, credit });
      toast.success('Photo details saved');
      router.refresh();
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.byField.altText || error.byField.caption || error.byField.credit)
      ) {
        setErrors({
          altText: error.byField.altText,
          caption: error.byField.caption,
          credit: error.byField.credit,
        });
      } else {
        toast.error(toErrorMessage(error));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="flex flex-col gap-3 p-3">
      <div className="relative">
        <Image
          src={`/files/${photo.fileId}`}
          alt={photo.altText}
          width={photo.width}
          height={photo.height}
          sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 90vw"
          className="aspect-[4/3] w-full rounded-md object-cover"
        />
        {isCover ? (
          <span className="absolute top-2 left-2">
            <Badge tone="neutral" className="bg-canvas/90 text-fg shadow">
              Cover
            </Badge>
          </span>
        ) : null}
      </div>
      <Field
        id={`${prefix}-alt`}
        label={`Description of photo ${position}`}
        hint="What a blind visitor needs to know, e.g. “JSS 2 pupils racing in the 100 m”."
        error={errors.altText}
        required
      >
        <Input
          value={altText}
          onChange={(event) => setAltText(event.target.value)}
          maxLength={200}
        />
      </Field>
      <Field id={`${prefix}-caption`} label="Caption" hint="Optional" error={errors.caption}>
        <Input
          value={caption}
          onChange={(event) => setCaption(event.target.value)}
          maxLength={300}
        />
      </Field>
      <Field
        id={`${prefix}-credit`}
        label="Photo credit"
        hint="Only for photos the school did not take, e.g. “Photo: A. Bello, CC BY 4.0”."
        error={errors.credit}
      >
        <Input value={credit} onChange={(event) => setCredit(event.target.value)} maxLength={200} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={save} loading={saving} disabled={!dirty}>
          Save
        </Button>
        {isCover ? null : (
          <ApiAction
            endpoint={`/api/admin/gallery/photos/${photo.id}/cover`}
            success="Cover photo changed"
          >
            Make cover
          </ApiAction>
        )}
        <ApiAction
          endpoint={`/api/admin/gallery/photos/${photo.id}`}
          method="DELETE"
          success="Photo removed"
          variant="ghost"
          confirm={{
            title: 'Remove this photo?',
            description: 'It is deleted from the website and cannot be brought back.',
            confirmLabel: 'Remove photo',
            tone: 'danger',
          }}
        >
          Remove
        </ApiAction>
      </div>
    </Card>
  );
};
