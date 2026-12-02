import 'server-only';

import type { Metadata } from 'next';

import { getSchoolProfile } from '@/server/settings-service';

import { appName, manifestPath, type AppArea } from './app-areas';

/** Points a page at its own app, so saving it saves that one and not the front page. */
export const appMetadata = async (area: AppArea): Promise<Metadata> => {
  const school = await getSchoolProfile();
  const name = appName(school.shortName, area);
  return {
    manifest: manifestPath(area),
    applicationName: name,
    appleWebApp: { capable: true, title: name, statusBarStyle: 'default' },
  };
};
