import 'server-only';

import { createHash } from 'node:crypto';

import { ValidationError } from '@/lib/api/errors';

/**
 * Upload checks shared by application documents, CVs and gallery photos.
 *
 * The type is decided by the file's first bytes, never by its name or the
 * browser's claim, so a script renamed to .pdf is refused. Files are stored
 * in Postgres (stored_files) and always served with nosniff, a sandboxing
 * CSP and, for private files, as attachments.
 *
 * Virus scanning needs an external scanner (ClamAV or a cloud service); it is
 * not included. Only PDF and common image formats are accepted, which keeps
 * the risk low.
 */

export type FileKind = 'pdf' | 'jpeg' | 'png' | 'webp';

export const CONTENT_TYPES: Record<FileKind, string> = {
  pdf: 'application/pdf',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  signature.every((byte, index) => bytes[offset + index] === byte);

export const sniffKind = (bytes: Uint8Array): FileKind | null => {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'pdf';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return 'webp';
  }
  return null;
};

/** Width and height from the image header, without decoding it. */
export const imageSize = (
  bytes: Uint8Array,
  kind: FileKind,
): { width: number; height: number } | null => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    if (kind === 'png') return { width: view.getUint32(16), height: view.getUint32(20) };
    if (kind === 'webp') {
      const chunk = String.fromCharCode(...bytes.slice(12, 16));
      if (chunk === 'VP8X') {
        return {
          width: 1 + (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16)),
          height: 1 + (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16)),
        };
      }
      if (chunk === 'VP8 ')
        return {
          width: view.getUint16(26, true) & 0x3fff,
          height: view.getUint16(28, true) & 0x3fff,
        };
      if (chunk === 'VP8L') {
        const b = bytes.slice(21, 25);
        return {
          width: 1 + (((b[1]! & 0x3f) << 8) | b[0]!),
          height: 1 + (((b[3]! & 0x0f) << 10) | (b[2]! << 2) | ((b[1]! & 0xc0) >> 6)),
        };
      }
      return null;
    }
    if (kind === 'jpeg') {
      let offset = 2;
      while (offset < bytes.length) {
        if (bytes[offset] !== 0xff) return null;
        const marker = bytes[offset + 1]!;
        const length = view.getUint16(offset + 2);
        // SOF0-SOF15, except DHT (C4), JPG (C8) and DAC (CC).
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
        }
        offset += 2 + length;
      }
    }
  } catch {
    return null;
  }
  return null;
};

export type CheckedUpload = {
  bytes: Uint8Array<ArrayBuffer>;
  kind: FileKind;
  contentType: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  width: number | null;
  height: number | null;
};

export const checkUpload = async (
  value: FormDataEntryValue | null,
  { allowed, maxBytes, field = 'file' }: { allowed: FileKind[]; maxBytes: number; field?: string },
): Promise<CheckedUpload> => {
  if (!value || typeof value === 'string' || value.size === 0) {
    throw new ValidationError([{ path: field, message: 'Choose a file to upload.' }]);
  }
  if (value.size > maxBytes) {
    throw new ValidationError([
      {
        path: field,
        message: `That file is ${(value.size / 1_048_576).toFixed(1)} MB. The limit is ${Math.round(maxBytes / 1_048_576)} MB: take a smaller photo or scan at a lower resolution.`,
      },
    ]);
  }
  const bytes = new Uint8Array(await value.arrayBuffer());
  const kind = sniffKind(bytes);
  if (!kind || !allowed.includes(kind)) {
    const names = allowed.map((entry) => entry.toUpperCase()).join(', ');
    throw new ValidationError([{ path: field, message: `Upload a ${names} file.` }]);
  }
  const size = kind === 'pdf' ? null : imageSize(bytes, kind);
  const safeName = (value.name || `upload.${kind}`).replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(-120);
  return {
    bytes,
    kind,
    contentType: CONTENT_TYPES[kind],
    fileName: safeName,
    sizeBytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    width: size?.width ?? null,
    height: size?.height ?? null,
  };
};

/** Headers for serving a stored file. Private files always download. */
export const fileResponseHeaders = (file: {
  contentType: string;
  fileName: string;
  sizeBytes: number;
  isPublic: boolean;
  sha256: string;
}) => ({
  'Content-Type': file.contentType,
  'Content-Length': String(file.sizeBytes),
  'Content-Disposition': `${file.isPublic ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy':
    "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
  'Cache-Control': file.isPublic ? 'public, max-age=31536000, immutable' : 'private, no-store',
  ETag: `"${file.sha256.slice(0, 32)}"`,
});
