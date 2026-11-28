import 'server-only';

import { createHash } from 'node:crypto';

import sharp from 'sharp';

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
