import 'server-only';

import { createHash } from 'node:crypto';

import sharp from 'sharp';

import type { PictureEdits } from '@/lib/picture-edit';

/**
 * One treatment for every picture the school uploads (gallery and media
 * library): turned the right way up, capped at 2400 px, saved as WebP with
 * all metadata removed, so no photo of a child can leak the GPS position of
 * a home or the school.
 */

export const MAX_IMAGE_EDGE = 2400;

export const encodeWebImage = async (input: Uint8Array) => {
  const { data, info } = await sharp(input, { failOn: 'error' })
    .rotate()
    .resize({
      width: MAX_IMAGE_EDGE,
      height: MAX_IMAGE_EDGE,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  return { bytes: new Uint8Array(data), width: info.width, height: info.height };
};

/**
 * The picture editor's changes, applied to an original (already re-encoded on
 * upload). Same order as the editor's preview: turn, mirror, crop, colours.
 */
export const editWebImage = async (input: Uint8Array, edits: PictureEdits) => {
  // Two passes: sharp would otherwise mirror before it turns.
  const turned = await sharp(input, { failOn: 'error' }).rotate(edits.rotate).png().toBuffer();
  const { data: base, info: size } = await sharp(turned)
    .flop(edits.flip)
    .png()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = size;
  const left = Math.min(width - 1, Math.round(edits.crop.x * width));
  const top = Math.min(height - 1, Math.round(edits.crop.y * height));
  let image = sharp(base).extract({
    left,
    top,
    width: Math.max(1, Math.min(width - left, Math.round(edits.crop.width * width))),
    height: Math.max(1, Math.min(height - top, Math.round(edits.crop.height * height))),
  });
  if (edits.brightness !== 100 || edits.saturation !== 100) {
    image = image.modulate({
      brightness: edits.brightness / 100,
      saturation: edits.saturation / 100,
    });
  }
  if (edits.contrast !== 100) {
    // Around mid grey, like the preview's CSS contrast().
    const slope = edits.contrast / 100;
    image = image.linear(slope, 128 * (1 - slope));
  }
  const { data, info } = await image.webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
  return { bytes: new Uint8Array(data), width: info.width, height: info.height };
};

/** The StoredFile row for an encoded, public picture. */
export const publicImageFile = (
  image: Awaited<ReturnType<typeof encodeWebImage>>,
  owner: {
    ownerType: string;
    ownerId: string | null;
    purpose: string;
    fileName: string;
    uploadedById: string | null;
  },
) => ({
  ownerType: owner.ownerType,
  ownerId: owner.ownerId,
  purpose: owner.purpose,
  fileName: owner.fileName.replace(/\.[a-z0-9]+$/i, '.webp'),
  contentType: 'image/webp',
  sizeBytes: image.bytes.length,
  sha256: createHash('sha256').update(image.bytes).digest('hex'),
  data: image.bytes,
  isPublic: true,
  width: image.width,
  height: image.height,
  uploadedById: owner.uploadedById,
});
