/**
 * What the picture editor can do to a library picture. Plain data and
 * arithmetic, shared by the editor's live preview and the server, which
 * applies the same numbers with sharp. The schema is validation/media-edit.ts.
 */

export const PICTURE_TURNS = [0, 90, 180, 270] as const;

export type PictureEdits = {
  /** Clockwise, in degrees. */
  rotate: (typeof PICTURE_TURNS)[number];
  /** Mirrored left to right, after turning. */
  flip: boolean;
  /** The part to keep, as fractions of the turned picture. */
  crop: { x: number; y: number; width: number; height: number };
  /** Percent; 100 is unchanged. */
  brightness: number;
  contrast: number;
  saturation: number;
};

export const NO_EDITS: PictureEdits = {
  rotate: 0,
  flip: false,
  crop: { x: 0, y: 0, width: 1, height: 1 },
  brightness: 100,
  contrast: 100,
  saturation: 100,
};

/** The smallest picture a crop may leave: anything less looks blurred on a page. */
export const MIN_PICTURE_EDGE = 160;

const FULL = 0.999;

export const isUnedited = (edits: PictureEdits): boolean =>
  edits.rotate === 0 &&
  !edits.flip &&
  edits.crop.width >= FULL &&
  edits.crop.height >= FULL &&
  edits.brightness === 100 &&
  edits.contrast === 100 &&
  edits.saturation === 100;

/** The picture's size once turned. */
export const turnedSize = (width: number, height: number, rotate: PictureEdits['rotate']) =>
  rotate === 90 || rotate === 270 ? { width: height, height: width } : { width, height };

export const PICTURE_SHAPES = {
  free: { label: 'As it is', ratio: null },
  wide: { label: 'Wide 16:9', ratio: 16 / 9 },
  classic: { label: 'Classic 4:3', ratio: 4 / 3 },
  square: { label: 'Square', ratio: 1 },
  portrait: { label: 'Portrait 3:4', ratio: 3 / 4 },
} as const;

export type PictureShape = keyof typeof PICTURE_SHAPES;

/**
 * The crop for a shape, zoomed in by `zoom` (1 to 4) and centred as near to
 * (cx, cy) as the edges allow. Fractions of a picture of the given size.
 */
export const cropFor = (
  size: { width: number; height: number },
  shape: PictureShape,
  zoom: number,
  cx: number,
  cy: number,
): PictureEdits['crop'] => {
  const ratio = PICTURE_SHAPES[shape].ratio ?? size.width / size.height;
  const own = size.width / size.height;
  const full = ratio > own ? { width: 1, height: own / ratio } : { width: ratio / own, height: 1 };
  const width = full.width / zoom;
  const height = full.height / zoom;
  const place = (centre: number, extent: number) =>
    Math.min(1 - extent, Math.max(0, centre - extent / 2));
  return { x: place(cx, width), y: place(cy, height), width, height };
};
