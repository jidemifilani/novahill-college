import type { Metadata } from 'next';

import { AppPage } from '@/components/site/app-page';
import { appMetadata } from '@/lib/app-metadata';

export const generateMetadata = async (): Promise<Metadata> => ({
  ...(await appMetadata('parents')),
  title: 'Get the app',
  description: 'Save the parent portal on your phone as an app, in a few taps.',
});

export default function ParentsAppPage() {
  return <AppPage area="parents" />;
}
