import type { MetadataRoute } from 'next';

import { themeHex } from '@/lib/site-theme/theme';
import { getSchoolProfile } from '@/server/settings-service';
import { appIconVersion } from '@/server/site-images';
import { getSiteTheme } from '@/server/site-settings';

/**
 * Web app manifest (recommendation 44): families can add the school to their
 * home screen, and it opens like an app.
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const [school, theme, version] = await Promise.all([
    getSchoolProfile(),
    getSiteTheme(),
    appIconVersion(),
  ]);
  const colours = themeHex(theme);
  return {
    name: school.schoolName,
    short_name: school.schoolName.split(' ')[0] ?? school.schoolName,
    description: `${school.schoolName}: admissions, news, calendar, and the student and parent portals.`,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: colours.lightCanvas,
    theme_color: colours.forest,
    lang: 'en-NG',
    icons: [
      { src: `/app-icon/192?v=${version}`, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: `/app-icon/512?v=${version}`, sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: `/app-icon/maskable-512?v=${version}`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      { name: 'Student portal', url: '/portal' },
      { name: 'Parent portal', url: '/parent' },
      { name: 'School calendar', url: '/events' },
    ],
  };
}
