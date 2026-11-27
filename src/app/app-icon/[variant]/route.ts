import sharp from 'sharp';

import { appIconSvg, isAppIconVariant } from '@/lib/app-icon';

/** PNG app icons, drawn from the crest SVG. They change only with a deploy. */
export const GET = async (_request: Request, { params }: { params: Promise<{ variant: string }> }) => {
  const { variant } = await params;
  if (!isAppIconVariant(variant)) return new Response(null, { status: 404 });
  const png = await sharp(Buffer.from(appIconSvg(variant))).png().toBuffer();
  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
    },
  });
};
