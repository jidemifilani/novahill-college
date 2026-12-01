import { isAppIconVariant } from '@/lib/app-icon';
import { renderAppIcon } from '@/server/site-images';

/** PNG app icons, from the site theme and logo. The address carries a version. */
export const GET = async (
  _request: Request,
  { params }: { params: Promise<{ variant: string }> },
) => {
  const { variant } = await params;
  if (!isAppIconVariant(variant)) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(await renderAppIcon(variant)), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
    },
  });
};
