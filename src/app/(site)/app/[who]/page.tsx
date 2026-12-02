import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';

import { AppPage } from '@/components/site/app-page';
import { isAppArea } from '@/lib/app-areas';
import { appMetadata } from '@/lib/app-metadata';

type Props = { params: Promise<{ who: string }> };

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const { who } = await params;
  return isAppArea(who)
    ? { ...(await appMetadata(who)), title: 'Get the app', robots: { index: false } }
    : {};
};

export default async function AreaAppPage({ params }: Props) {
  const { who } = await params;
  if (!isAppArea(who)) notFound();
  if (who === 'parents') permanentRedirect('/app');
  return <AppPage area={who} />;
}
