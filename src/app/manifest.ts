import type { MetadataRoute } from 'next';

import { getSchoolProfile } from '@/server/settings-service';

/**
 * Web app manifest (recommendation 44): families can add the school to their
 * home screen, and it opens like an app.
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const school = await getSchoolProfile();
  return {
    name: school.schoolName,
    short_name: school.schoolName.split(' ')[0] ?? school.schoolName,
    description: `${school.schoolName}: admissions, news, calendar, and the student and parent portals.`,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#0d1220',
    theme_color: '#0d1220',
    lang: 'en-NG',
    icons: [
      { src: '/app-icon/192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/app-icon/512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/app-icon/maskable-512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Student portal', url: '/portal' },
      { name: 'Parent portal', url: '/parent' },
      { name: 'School calendar', url: '/events' },
    ],
  };
}
