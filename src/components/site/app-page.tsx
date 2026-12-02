import Link from 'next/link';
import QRCode from 'qrcode';
import { Gauge, House, WifiOff } from 'lucide-react';

import { InstallApp } from '@/components/site/install-app';
import { Card, Eyebrow, Section } from '@/components/ui/surface';
import { APP_AREAS, appName, type AppArea } from '@/lib/app-areas';
import { serverEnv } from '@/lib/env';
import { getSchoolProfile } from '@/server/settings-service';

const WHO: Record<AppArea, { title: string; intro: string; gains: [string, string][] }> = {
  parents: {
    title: 'Keep the school on your phone',
    intro:
      'Save the parent portal as an app. It opens with one tap, like any other app on your phone, and there is nothing to download from a store.',
    gains: [
      ['Straight to your children', 'Report cards, fees, attendance, homework and notices.'],
      ['Works on a weak network', 'Report cards and timetables you have opened stay readable.'],
      ['Light on data and space', 'Smaller than a photo, and it never needs updating.'],
    ],
  },
  students: {
    title: 'Keep the student portal on your phone',
    intro:
      'Save the student portal as an app. It opens with one tap, like any other app on your phone, and there is nothing to download from a store.',
    gains: [
      ['Straight to your work', 'Results, timetable, homework, clubs and notices.'],
      ['Works on a weak network', 'Your timetable and report cards stay readable.'],
      ['Light on data and space', 'Smaller than a photo, and it never needs updating.'],
    ],
  },
  staff: {
    title: 'Keep the staff area on your phone',
    intro:
      'Save the staff area as an app and enter scores or take the register from your phone, anywhere in the school.',
    gains: [
      ['Straight to your score sheets', 'The dashboard opens on the ones still to finish.'],
      ['Safe on a weak network', 'Scores are kept on the phone until they are saved.'],
      ['Light on data and space', 'Smaller than a photo, and it never needs updating.'],
    ],
  },
};
const ICONS = [House, WifiOff, Gauge];
const LINK: Record<AppArea, string> = {
  parents: 'I am a parent',
  students: 'I am a student',
  staff: 'I work at the school',
};

/** /app, /app/students and /app/staff: how to save the site as an app. */
export const AppPage = async ({ area }: { area: AppArea }) => {
  const school = await getSchoolProfile();
  const name = appName(school.shortName, area);
  const app = APP_AREAS[area];
  const copy = WHO[area];
  const url = `${serverEnv.APP_URL.replace(/\/$/, '')}${app.page}`;
  const code = await QRCode.toString(url, {
    type: 'svg',
    margin: 2,
    errorCorrectionLevel: 'M',
    // Black on white in every theme: cameras need the contrast.
    color: { dark: '#000000', light: '#ffffff' },
  });
  const others = (Object.keys(APP_AREAS) as AppArea[]).filter((other) => other !== area);

  return (
    <Section className="pt-14 pb-10 sm:pt-20">
      <div className="rise-in mb-10 flex max-w-3xl flex-col gap-4">
        <Eyebrow>{name}</Eyebrow>
        <h1 className="text-headline text-fg">{copy.title}</h1>
        <p className="text-muted text-lg">{copy.intro}</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="self-start p-6 sm:p-8">
          <InstallApp name={name} start={app.start} />
        </Card>
        <div className="flex flex-col gap-6">
          <Card as="section" aria-labelledby="code-heading" className="hidden lg:block">
            <h2 id="code-heading" className="text-fg mb-4 text-lg font-semibold">
              Scan with your phone
            </h2>
            {/* eslint-disable-next-line @next/next/no-img-element -- an inline drawing, nothing to optimise */}
            <img
              src={`data:image/svg+xml;base64,${Buffer.from(code).toString('base64')}`}
              alt={`QR code for ${url}`}
              width={200}
              height={200}
              className="rounded-md"
            />
            <p className="text-muted mt-3 text-sm [overflow-wrap:anywhere]">{url}</p>
          </Card>
          <ul className="flex flex-col gap-4">
            {copy.gains.map(([title, body], index) => {
              const Icon = ICONS[index] ?? Gauge;
              return (
                <li key={title} className="flex items-start gap-3">
                  <Icon
                    aria-hidden
                    size={24}
                    strokeWidth={1.75}
                    className="text-accent-text mt-0.5 shrink-0"
                  />
                  <span>
                    <span className="text-fg block font-semibold">{title}</span>
                    <span className="text-muted">{body}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <nav aria-label="Other apps" className="mt-10 flex flex-wrap gap-x-6 gap-y-1">
        {others.map((other) => (
          <Link
            key={other}
            href={APP_AREAS[other].page}
            className="text-accent-text inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline"
          >
            {LINK[other]}
          </Link>
        ))}
      </nav>
    </Section>
  );
};
