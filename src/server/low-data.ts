import 'server-only';

import { cookies, headers } from 'next/headers';
import { cache } from 'react';

import { isLite, LITE_COOKIE } from '@/lib/low-data';

/** Whether this request asked for the lighter page. Read once per render. */
export const isLiteRequest = cache(async (): Promise<boolean> => {
  const [jar, list] = await Promise.all([cookies(), headers()]);
  return isLite(jar.get(LITE_COOKIE)?.value, list.get('save-data'));
});
