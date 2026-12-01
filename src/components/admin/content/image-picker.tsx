'use client';

import { ImageOff } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

import { PanelLoading } from './panel-loading';
import { EditPictureButton } from './picture-editor';
import type { LibraryImage, SavedPicture } from './picture-types';
import { thumbnailUrl as thumbnail } from './thumbnail';

const PicturePickerPanel = dynamic(
  () => import('./picture-picker-panel').then((module) => module.PicturePickerPanel),
  { ssr: false, loading: () => <PanelLoading label="Loading the pictures" /> },
);

/** Opens the media library and the built-in photos, and hands back the one chosen. */
export const PicturePicker = ({
  label,
  canUpload = true,
  trigger,
  onChoose,
  ...panel
}: {
  label: string;
  value: string;
  library: LibraryImage[];
  onLibraryChange: (images: LibraryImage[]) => void;
  onChoose: (image: LibraryImage) => void;
  /** Uploading needs content.manage; others pick from what is there. */
  canUpload?: boolean;
  trigger: ReactNode;
}) => {
  const [open, setOpen] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={`Choose: ${label}`}
      description={
        canUpload
          ? 'Pick from the media library or the built-in photos, or upload a new picture.'
          : 'Pick from the media library or the built-in photos.'
      }
      className="max-w-3xl"
      trigger={trigger}
    >
      <PicturePickerPanel
        {...panel}
        canUpload={canUpload}
        onChoose={(image) => {
          onChoose(image);
          setOpen(false);
        }}
      />
    </Dialog>
  );
};

/** The library with one picture's new version in place, after the picture editor. */
export const withEdited = (
  library: LibraryImage[],
  ref: string,
  saved: SavedPicture,
): LibraryImage[] =>
  library.map((image) =>
    image.ref === ref
      ? {
          ...image,
          src: saved.src,
          focus: `${saved.focusX}% ${saved.focusY}%`,
          editable: image.editable
            ? {
                ...image.editable,
                edits: saved.edits,
                focusX: saved.focusX,
                focusY: saved.focusY,
              }
            : undefined,
        }
      : image,
  );

/**
 * A picture field: shows the chosen picture large, with its description and
 * credit, and opens the picker or the picture editor. New pictures can be
 * uploaded right there, so unsaved edits on the page are never lost.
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
  contain = false,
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
  canUpload?: boolean;
  /** Show the whole picture instead of filling the frame (logos). */
  contain?: boolean;
}) => {
  const router = useRouter();
  const current = library.find((image) => image.ref === value);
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
      <div className="flex flex-wrap items-start gap-4">
        <div className="border-line bg-surface-strong aspect-[16/10] w-64 max-w-full shrink-0 overflow-hidden rounded-md border">
          {current ? (
            // eslint-disable-next-line @next/next/no-img-element -- optimised thumbnail URL
            <img
              src={thumbnail(current.src, 640)}
              alt={current.alt}
              className={cn('size-full', contain ? 'object-contain p-3' : 'object-cover')}
              style={{ objectPosition: current.focus }}
            />
          ) : (
            <span className="text-subtle grid size-full place-items-center">
              <ImageOff aria-hidden size={24} strokeWidth={1.75} />
              <span className="sr-only">No picture chosen</span>
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-1 basis-56 flex-col items-start gap-2">
          {current ? (
            <p className="text-muted text-sm">
              {current.alt}
              {current.credit ? (
                <span className="text-subtle block">Credit: {current.credit}</span>
              ) : null}
            </p>
          ) : value ? (
            <p className="text-danger text-sm font-medium">
              The chosen picture is no longer in the media library. Choose another.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <PicturePicker
              label={label}
              value={value}
              library={library}
              onLibraryChange={onLibraryChange}
              onChoose={(image) => onChange(image.ref)}
              canUpload={canUpload}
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
            />
            {current?.editable && canUpload ? (
              <EditPictureButton
                picture={current.editable}
                onSaved={(saved) => {
                  onLibraryChange(withEdited(library, current.ref, saved));
                  router.refresh();
                }}
              />
            ) : null}
            {optional && value ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange('')}>
                Remove picture
              </Button>
            ) : null}
          </div>
          {error ? (
            <p id={`${id}-error`} className="text-danger text-sm font-medium">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
};
