import type { Metadata } from 'next';
import Link from 'next/link';
import { Bus, MapPin } from 'lucide-react';

import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card, Eyebrow, Section } from '@/components/ui/surface';
import { IntroWithPhoto } from '@/components/site/photo-slides';
import { fillTokens } from '@/lib/content/fields';
import { formatNaira } from '@/lib/money';
import { isLiteRequest } from '@/server/low-data';
import { getSchoolProfile } from '@/server/settings-service';
import { contentTokens, getPageContent, resolveImages } from '@/server/site-content';
import { listPublicRoutes, seatsTaken } from '@/server/transport-service';

export const metadata: Metadata = {
  title: 'School bus',
  description: 'School bus routes, stops, pick-up times and fees.',
};

export default async function TransportPage() {
  const [routes, page, school] = await Promise.all([
    listPublicRoutes(),
    getPageContent('transport'),
    getSchoolProfile(),
  ]);
  const taken = await seatsTaken(routes.map((route) => route.id));
  const t = (value: string) => fillTokens(value, contentTokens(school));
  const [lite, images] = await Promise.all([isLiteRequest(), resolveImages(page)]);

  return (
    <Section className="pt-14 pb-10 sm:pt-20">
      <IntroWithPhoto image={images.get(page.intro.photo)} lite={lite}>
        <div className="rise-in flex max-w-2xl flex-col gap-4">
          {page.intro.eyebrow ? <Eyebrow>{t(page.intro.eyebrow)}</Eyebrow> : null}
          <h1 className="text-headline text-fg">{t(page.intro.title)}</h1>
          <p className="text-muted text-lg">{t(page.intro.body)}</p>
        </div>
      </IntroWithPhoto>

      <section aria-labelledby="routes-heading" className="mb-14 flex flex-col gap-4">
        <h2 id="routes-heading" className="text-title text-fg">
          Routes and stops
        </h2>
        {routes.length === 0 ? (
          <Card>
            <EmptyState icon={Bus} title="Routes are being planned">
              Bus routes for the coming term will be published here. Ask the school office about
              transport in the meantime.
            </EmptyState>
          </Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {routes.map((route) => {
              const left = Math.max(0, route.seats - (taken.get(route.id) ?? 0));
              return (
                <Card
                  as="article"
                  key={route.id}
                  className="flex flex-col gap-4"
                  aria-labelledby={`route-${route.code}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-col gap-1">
                      <Badge tone="accent" className="self-start">
                        {route.code}
                      </Badge>
                      <h3 id={`route-${route.code}`} className="text-fg text-lg font-semibold">
                        {route.name}
                      </h3>
                    </div>
                    <div className="text-right">
                      <p className="text-fg text-lg font-semibold tabular-nums">
                        {formatNaira(route.feePerTermKobo)}
                      </p>
                      <p className="text-muted text-xs">per term</p>
                    </div>
                  </div>
                  {route.description ? (
                    <p className="text-muted text-sm">{route.description}</p>
                  ) : null}
                  <table className="w-full text-sm">
                    <caption className="sr-only">Stops on route {route.code}</caption>
                    <thead>
                      <tr className="text-subtle text-left text-xs tracking-wide uppercase">
                        <th scope="col" className="pb-2 font-medium">
                          Stop
                        </th>
                        <th scope="col" className="pb-2 text-right font-medium">
                          Morning
                        </th>
                        <th scope="col" className="pb-2 text-right font-medium">
                          Afternoon
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {route.stops.map((stop) => (
                        <tr key={stop.id} className="border-line border-t">
                          <td className="py-2 pr-2">
                            <span className="text-fg inline-flex items-start gap-1.5">
                              <MapPin
                                aria-hidden
                                size={16}
                                strokeWidth={1.75}
                                className="text-accent-text mt-0.5 shrink-0"
                              />
                              <span>
                                {stop.name}
                                {stop.landmark ? (
                                  <span className="text-muted block text-xs">{stop.landmark}</span>
                                ) : null}
                              </span>
                            </span>
                          </td>
                          <td className="text-fg py-2 text-right tabular-nums">
                            {stop.pickupTime}
                          </td>
                          <td className="text-fg py-2 text-right tabular-nums">
                            {stop.dropoffTime}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="text-muted text-sm">
                    Leaves school at {route.afternoonDeparts} ·{' '}
                    {left === 0
                      ? 'Full: ask about the waiting list'
                      : `${left} seat${left === 1 ? '' : 's'} left`}
                  </p>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section aria-labelledby="rules-heading" className="flex flex-col gap-3">
          <h2 id="rules-heading" className="text-title text-fg">
            {t(page.rules.title)}
          </h2>
          <ul className="text-muted flex list-disc flex-col gap-2 pl-5">
            {page.rules.items.map((item) => (
              <li key={item.slice(0, 40)}>{t(item)}</li>
            ))}
          </ul>
        </section>
        <Card as="section" aria-labelledby="booking-heading" className="flex flex-col gap-3">
          <h2 id="booking-heading" className="text-fg text-lg font-semibold">
            {t(page.booking.title)}
          </h2>
          <p className="text-muted">{t(page.booking.body)}</p>
          <div>
            <Link href="/contact?topic=FEES" className={buttonClasses('primary', 'md')}>
              Ask about a seat
            </Link>
          </div>
        </Card>
      </div>
    </Section>
  );
}
