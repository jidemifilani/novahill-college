import type { PictureEdits } from '@/lib/picture-edit';

export type LibraryImage = {
  /** "media:<id>" or "builtin:<key>". */
  ref: string;
  src: string;
  alt: string;
  credit: string | null;
  group: 'media' | 'builtin';
  /** CSS object-position, when the picture has a focus point of its own. */
  focus?: string | undefined;
  /** Only library pictures can be edited; the built-in photos are part of the site. */
  editable?: EditablePicture | undefined;
};

/** What the picture editor needs: the original upload and the edit on top of it. */
export type EditablePicture = {
  id: string;
  alt: string;
  originalSrc: string;
  edits: Partial<PictureEdits> | null;
  focusX: number;
  focusY: number;
};

/** What the picture editor hands back once the server has saved. */
export type SavedPicture = {
  src: string;
  focusX: number;
  focusY: number;
  edits: PictureEdits;
};
