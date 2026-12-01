'use client';

import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Input } from '@/components/ui/form';
import { cn } from '@/lib/utils';

import { MediaUploader } from './media-uploader';
import type { LibraryImage } from './picture-types';
import { thumbnailUrl as thumbnail } from './thumbnail';

/** What the picture picker's dialog holds. Loaded by image-picker.tsx when it opens. */
export const PicturePickerPanel = ({
  value,
  library,
  onLibraryChange,
  onChoose: choose,
  canUpload,
}: {
  value: string;
  library: LibraryImage[];
  onLibraryChange: (images: LibraryImage[]) => void;
  onChoose: (image: LibraryImage) => void;
  canUpload: boolean;
}) => {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle ? library.filter((image) => image.alt.toLowerCase().includes(needle)) : library;
  }, [library, query]);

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
                onClick={() => choose(image)}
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
                  style={{ objectPosition: image.focus }}
                />
              </button>
            </li>
          ))}
        </ul>
      </section>
    );
  };

  return (
    <div className="-mx-1 flex max-h-[70dvh] flex-col gap-5 overflow-y-auto p-1">
      {canUpload ? (
        <details className="border-line rounded-md border p-3">
          <summary className="text-fg min-h-11 cursor-pointer py-2 font-semibold">
            Upload a new picture
          </summary>
          <div className="mt-3">
            <MediaUploader
              onUploaded={(image) => {
                onLibraryChange([image, ...library]);
                choose(image);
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
        <p className="text-muted text-sm">
          {library.length === 0
            ? 'No pictures yet. Upload one above.'
            : 'No pictures match that search.'}
        </p>
      ) : null}
    </div>
  );
};
