import { PHOTO_CREDITS, type PhotoKey } from '@/content/photo-credits';

/**
 * How the website editor stores a picture choice, as one string:
 *  - "builtin:<key>": a photo that ships with the site (src/assets/photos),
 *  - "media:<uuid>":  a picture uploaded to the media library.
 */

export type ParsedImageRef = { kind: 'builtin'; key: PhotoKey } | { kind: 'media'; id: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const parseImageRef = (ref: string): ParsedImageRef | null => {
  if (ref.startsWith('builtin:')) {
    const key = ref.slice('builtin:'.length);
    return Object.hasOwn(PHOTO_CREDITS, key) ? { kind: 'builtin', key: key as PhotoKey } : null;
  }
  if (ref.startsWith('media:')) {
    const id = ref.slice('media:'.length);
    return UUID.test(id) ? { kind: 'media', id } : null;
  }
  return null;
};

export const builtinRef = (key: PhotoKey) => `builtin:${key}`;
export const mediaRef = (id: string) => `media:${id}`;

/** Every image reference in a block of content, wherever it sits. */
export const collectImageRefs = (value: unknown, found = new Set<string>()): Set<string> => {
  if (typeof value === 'string') {
    if (parseImageRef(value)) found.add(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectImageRefs(item, found);
  } else if (value && typeof value === 'object') {
    for (const item of Object.values(value)) collectImageRefs(item, found);
  }
  return found;
};
