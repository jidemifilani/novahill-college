import { APP_AREAS, appName, isAppArea } from '@/lib/app-areas';
import { themeHex } from '@/lib/site-theme/theme';
import { getSchoolProfile } from '@/server/settings-service';
import { appIconVersion } from '@/server/site-images';
import { getSiteTheme } from '@/server/site-settings';

/** The web app manifest of the parents', students' or staff app. */
export const GET = async (_request: Request, { params }: { params: Promise<{ area: string }> }) => {
  const { area } = await params;
  if (!isAppArea(area)) return new Response(null, { status: 404 });
  const [school, theme, version] = await Promise.all([
    getSchoolProfile(),
    getSiteTheme(),
    appIconVersion(),
  ]);
  const colours = themeHex(theme);
  const app = APP_AREAS[area];
  const name = appName(school.shortName, area);
  const icon = (variant: string, size: number, purpose: string) => ({
    src: `/app-icon/${variant}?v=${version}`,
    sizes: `${size}x${size}`,
    type: 'image/png',
    purpose,
  });
  return Response.json(
    {
      // The id keeps the three apps apart, and an installed one itself if its start page moves.
      id: `/?app=${area}`,
      name,
      short_name: name,
      description: `${school.schoolName}. ${app.description}`,
      start_url: app.start,
      // Everything on the site opens inside the app, sign-in pages included.
      scope: '/',
      display: 'standalone',
      background_color: colours.lightCanvas,
      theme_color: colours.forest,
      lang: 'en-NG',
      categories: ['education'],
      icons: [
        icon('192', 192, 'any'),
        icon('512', 512, 'any'),
        icon('maskable-512', 512, 'maskable'),
      ],
      shortcuts: app.shortcuts,
    },
    {
      headers: {
        'Content-Type': 'application/manifest+json',
        'Cache-Control': 'public, max-age=3600',
      },
    },
  );
};
