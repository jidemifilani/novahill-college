import 'server-only';

import type { LibraryImage } from '@/components/admin/content/picture-types';
import type { PictureEdits } from '@/lib/picture-edit';
import { photo, PHOTO_KEYS } from '@/content/photos';

import { listMediaForPicker, type MediaItem } from './media-service';
import type { ServiceActor } from './types';

export const libraryImage = (item: MediaItem): LibraryImage => ({
  ref: `media:${item.id}`,
  src: `/files/${item.fileId}`,
  alt: item.altText,
  credit: item.credit,
  group: 'media',
  focus: `${item.focusX}% ${item.focusY}%`,
  editable: {
    id: item.id,
    alt: item.altText,
    originalSrc: `/files/${item.originalFileId ?? item.fileId}`,
    edits: item.edits as Partial<PictureEdits> | null,
    focusX: item.focusX,
    focusY: item.focusY,
  },
});

/**
 * Everything a picture picker offers: the media library (newest first), then
 * the photos that ship with the site. Used by the website editor and by the
 * news editor's cover photo.
 */
export const buildImageLibrary = async (actor: ServiceActor): Promise<LibraryImage[]> => {
  const media = await listMediaForPicker(actor);
  return [
    ...media.map(libraryImage),
    ...PHOTO_KEYS.map((key) => {
      const builtin = photo(key);
      return {
        ref: `builtin:${key}`,
        src: builtin.image.src,
        alt: builtin.alt,
        credit: builtin.credit.author,
        group: 'builtin' as const,
      };
    }),
  ];
};
