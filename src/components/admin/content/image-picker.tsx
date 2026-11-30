'use client';

import { ImageOff, Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/form';
import { cn } from '@/lib/utils';

import { MediaUploader, thumbnail, type LibraryImage } from './media-uploader';

/**
 * A picture field in the website editor: shows the chosen picture and opens
 * a picker with the media library and the built-in photos. New pictures can
 * be uploaded right there, so unsaved edits on the page are never lost.
 */
export const ImagePickerField = ({
  id,
  label,
  hint,
  optional,
  value,
  onChange,
  error,
  library,
  onLibraryChange,
  canUpload = true,
}: {
  id: string;
  label: string;
  hint?: string | undefined;
  optional?: boolean | undefined;
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
  library: LibraryImage[];
  onLibraryChange: (images: LibraryImage[]) => void;
  /** Uploading needs content.manage; others pick from what is there. */
  canUpload?: boolean;
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const current = library.find((image) => image.ref === value);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle ? library.filter((image) => image.alt.toLowerCase().includes(needle)) : library;
  }, [library, query]);

  const choose = (ref: string) => {
    onChange(ref);
    setOpen(false);
  };

  const group = (name: LibraryImage['group'], title: string) => {
    const items = filtered.filter((image) => image.group === name);
    if (items.length === 0) return null;
    return (
      <section className="flex flex-col gap-2">
        <h3 className="text-fg text-sm font-semibold">{title}</h3>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {items.map((image) => (
            <li key={image.ref}>
              <button
                type="button"
                onClick={() => choose(image.ref)}
                aria-pressed={image.ref === value}
                aria-label={image.alt}
                className={cn(
                  'focus-visible:ring-accent block w-full overflow-hidden rounded-md outline-none focus-visible:ring-2',
                  image.ref === value &&
                    'ring-accent ring-2 ring-offset-2 ring-offset-[var(--color-surface)]',
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- optimised thumbnail URL */}
                <img
                  src={thumbnail(image.src, 256)}
                  alt=""
                  loading="lazy"
                  className="aspect-[4/3] w-full object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      </section>
    );
  };

  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-label`} className="text-fg text-sm font-medium">
        {label}
        {optional ? <span className="text-subtle font-normal"> (optional)</span> : null}
      </span>
      {hint ? (
        <p id={`${id}-hint`} className="text-subtle text-sm">
          {hint}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <div className="border-line bg-surface size-28 shrink-0 overflow-hidden rounded-md border">
          {current ? (
            // eslint-disable-next-line @next/next/no-img-element -- optimised thumbnail URL
            <img
              src={thumbnail(current.src, 256)}
              alt={current.alt}
              className="size-full object-cover"
            />
          ) : (
            <span className="text-subtle grid size-full place-items-center">
              <ImageOff aria-hidden size={24} strokeWidth={1.75} />
              <span className="sr-only">No picture chosen</span>
            </span>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <Dialog
            open={open}
            onOpenChange={setOpen}
            title={`Choose: ${label}`}
            description="Pick from the media library or the built-in photos, or upload a new picture."
            className="max-w-3xl"
            trigger={
              <Button
                id={id}
                type="button"
                variant="secondary"
                size="sm"
                aria-describedby={
                  [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].join(' ').trim() ||
                  undefined
                }
              >
                {current ? 'Change picture' : 'Choose a picture'}
              </Button>
            }
          >
            <div className="flex max-h-[70dvh] flex-col gap-5 overflow-y-auto pr-1">
              {canUpload ? (
                <details className="border-line rounded-md border p-3">
                  <summary className="text-fg cursor-pointer font-semibold">
                    Upload a new picture
                  </summary>
                  <div className="mt-3">
                    <MediaUploader
                      onUploaded={(image) => {
                        onLibraryChange([image, ...library]);
                        choose(image.ref);
                      }}
                    />
                  </div>
                </details>
              ) : null}
              <label className="relative block">
                <span className="sr-only">Search pictures by description</span>
                <Search
                  aria-hidden
                  size={16}
                  strokeWidth={1.75}
                  className="text-subtle absolute top-1/2 left-3 -translate-y-1/2"
                />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search by description"
                  className="pl-9"
                />
              </label>
              {group('media', 'Media library')}
              {group('builtin', 'Built-in photos')}
              {filtered.length === 0 ? (
                <p className="text-muted text-sm">No pictures match that search.</p>
              ) : null}
            </div>
          </Dialog>
          {optional && value ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange('')}>
              Remove picture
            </Button>
          ) : null}
        </div>
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-danger text-sm font-medium">
          {error}
        </p>
      ) : null}
    </div>
  );
};
