'use client';

import { ImagePlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { ApiAction } from '@/components/admin/api-action';
import { MediaUploader } from '@/components/admin/content/media-uploader';
import type { EditablePicture } from '@/components/admin/content/picture-types';
import { thumbnailUrl as thumbnail } from '@/components/admin/content/thumbnail';
import { EditPictureButton } from '@/components/admin/content/picture-editor';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api, ApiError, toErrorMessage } from '@/lib/client/api';

type Item = {
  id: string;
  src: string;
  altText: string;
  credit: string | null;
  focus: string;
  editable: EditablePicture;
};

const MediaCard = ({ item }: { item: Item }) => {
  const router = useRouter();
  const [altText, setAltText] = useState(item.altText);
  const [credit, setCredit] = useState(item.credit ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const dirty = altText !== item.altText || credit !== (item.credit ?? '');

  const save = async () => {
    setErrors({});
    setSaving(true);
    try {
      await api.patch(`/api/admin/media/${item.id}`, { altText, credit });
      toast.success('Picture details saved');
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.byField).length > 0)
        setErrors(error.byField);
      else toast.error('Not saved', { description: toErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="flex flex-col gap-3 p-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- optimised thumbnail URL */}
      <img
        src={thumbnail(item.src)}
        alt={item.altText}
        className="aspect-[4/3] w-full rounded-md object-cover"
        style={{ objectPosition: item.focus }}
      />
      <Field id={`media-${item.id}-alt`} label="Description" required error={errors.altText}>
        <Input
          value={altText}
          onChange={(event) => setAltText(event.target.value)}
          maxLength={200}
        />
      </Field>
      <Field id={`media-${item.id}-credit`} label="Credit" hint="Optional" error={errors.credit}>
        <Input value={credit} onChange={(event) => setCredit(event.target.value)} maxLength={200} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={save} loading={saving} disabled={!dirty}>
          Save
        </Button>
        <EditPictureButton picture={item.editable} onSaved={() => router.refresh()} />
        <ApiAction
          endpoint={`/api/admin/media/${item.id}`}
          method="DELETE"
          success="Picture deleted"
          variant="ghost"
          confirm={{
            title: 'Delete this picture?',
            description:
              'It is removed from the media library. A picture still used on a page cannot be deleted.',
            confirmLabel: 'Delete picture',
            tone: 'danger',
          }}
        >
          Delete
        </ApiAction>
      </div>
    </Card>
  );
};

/** The media library: upload pictures for the website editor, describe and credit them. */
export const MediaLibrary = ({ items }: { items: Item[] }) => {
  const router = useRouter();
  return (
    <div className="flex flex-col gap-8">
      <Card className="max-w-2xl">
        <h2 className="text-fg mb-4 text-lg font-semibold">Add a picture</h2>
        <MediaUploader onUploaded={() => router.refresh()} />
      </Card>
      <section aria-labelledby="library-heading" className="flex flex-col gap-4">
        <h2 id="library-heading" className="text-title text-fg">
          Pictures ({items.length})
        </h2>
        {items.length === 0 ? (
          <Card>
            <EmptyState icon={ImagePlus} title="No pictures uploaded yet">
              Upload the school&apos;s own photos here, then choose them for slideshows and pages
              under Website pages. The built-in sample photos are always available too.
            </EmptyState>
          </Card>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <li key={item.id}>
                <MediaCard item={item} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
