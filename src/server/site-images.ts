import 'server-only';

import { createHash } from 'node:crypto';

import sharp from 'sharp';

import { APP_ICON_VARIANTS, appIconSvg, type AppIconVariant } from '@/lib/app-icon';
import { parseImageRef } from '@/lib/content/image-ref';
import { db } from '@/lib/db';
import { themeHex } from '@/lib/site-theme/theme';

import { findMediaByIds } from './media-service';
import { getContentSettings, getSiteLogo, getSiteTheme } from './site-settings';

/** Pictures drawn from the site theme: app icons and the link-preview photo. */

/** Changes whenever the colours or the logo do, so browsers fetch new icons. */
export const appIconVersion = async (): Promise<string> => {
  const [theme, logo] = await Promise.all([getSiteTheme(), getSiteLogo()]);
  return createHash('sha256')
    .update(JSON.stringify([theme.preset, theme.brandHue, theme.accentHue, theme.strength, logo]))
    .digest('hex')
    .slice(0, 10);
};

export const renderAppIcon = async (variant: AppIconVariant): Promise<Uint8Array> => {
  const { size, maskable } = APP_ICON_VARIANTS[variant];
  const [theme, logo] = await Promise.all([getSiteTheme(), getSiteLogo()]);
  const file = logo
    ? await db.storedFile.findUnique({ where: { id: logo.fileId }, select: { data: true } })
    : null;
  if (file) {
    // The logo on white, inside the part no phone crops away.
    const inner = Math.round(size * (maskable ? 0.62 : 0.8));
    const mark = await sharp(new Uint8Array(file.data))
      .resize({ width: inner, height: inner, fit: 'inside' })
      .toBuffer();
    const plate = maskable
      ? sharp({ create: { width: size, height: size, channels: 4, background: '#ffffff' } })
      : sharp(
          Buffer.from(
            `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size / 4}" fill="#ffffff"/></svg>`,
          ),
        );
    return new Uint8Array(
      await plate
        .composite([{ input: mark, gravity: 'centre' }])
        .png()
        .toBuffer(),
    );
  }
  const colours = themeHex(theme);
  const svg = appIconSvg(variant, {
    background: colours.forest,
    shield: colours.brand,
    line: colours.brandOnDark,
    mark: colours.highlight,
  });
  return new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
};

/** The logo as a PNG for the drawn link card, at most `box` in either direction, or null. */
export const logoForCard = async (box: {
  width: number;
  height: number;
}): Promise<{ src: string; width: number; height: number } | null> => {
  const logo = await getSiteLogo();
  const file = logo
    ? await db.storedFile.findUnique({ where: { id: logo.fileId }, select: { data: true } })
    : null;
  if (!file) return null;
  const { data, info } = await sharp(new Uint8Array(file.data))
    .resize({ ...box, fit: 'inside' })
    .png()
    .toBuffer({ resolveWithObject: true });
  return {
    src: `data:image/png;base64,${data.toString('base64')}`,
    width: info.width,
    height: info.height,
  };
};

/** The chosen link-preview photo, cut to the size link previews use, or null. */
export const shareImage = async (size: {
  width: number;
  height: number;
}): Promise<Uint8Array | null> => {
  const ref = parseImageRef((await getContentSettings()).sharing.image);
  if (ref?.kind !== 'media') return null;
  const item = (await findMediaByIds([ref.id])).get(ref.id);
  const file = item
    ? await db.storedFile.findUnique({ where: { id: item.fileId }, select: { data: true } })
    : null;
  if (!item || !file) return null;

  // Cover the frame, keeping the picture's focus point in view.
  const scale = Math.max(size.width / item.width, size.height / item.height);
  const width = Math.ceil(item.width * scale);
  const height = Math.ceil(item.height * scale);
  return new Uint8Array(
    await sharp(new Uint8Array(file.data))
      .resize(width, height)
      .extract({
        left: Math.round(((width - size.width) * item.focusX) / 100),
        top: Math.round(((height - size.height) * item.focusY) / 100),
        ...size,
      })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer(),
  );
};
