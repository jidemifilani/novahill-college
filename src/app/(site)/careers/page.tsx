import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BriefcaseBusiness, CalendarClock } from 'lucide-react';

import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card, Eyebrow, Section } from '@/components/ui/surface';
import { IntroWithPhoto } from '@/components/site/photo-slides';
import { fillTokens } from '@/lib/content/fields';
import { JOB_TYPE_LABEL } from '@/lib/labels';
import { formatDate } from '@/lib/utils';
import { listOpenJobs } from '@/server/careers-service';
import { isLiteRequest } from '@/server/low-data';
import { getSchoolProfile } from '@/server/settings-service';
import { contentTokens, getPageContent, resolveImages } from '@/server/site-content';

export const metadata: Metadata = {
  title: 'Careers',
  description: 'Teaching and support vacancies. Apply online with your CV.',
};

export default async function CareersPage() {
  const [jobs, page, school] = await Promise.all([
    listOpenJobs(),
    getPageContent('careers'),
    getSchoolProfile(),
  ]);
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

      <section aria-labelledby="vacancies-heading" className="mb-14 flex flex-col gap-4">
        <h2 id="vacancies-heading" className="text-title text-fg">
          Open vacancies {jobs.length > 0 ? `(${jobs.length})` : ''}
        </h2>
        {jobs.length === 0 ? (
          <Card>
            <EmptyState icon={BriefcaseBusiness} title={t(page.empty.title)}>
              {t(page.empty.body)}
            </EmptyState>
          </Card>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {jobs.map((job) => (
              <li key={job.slug}>
                <Card className="flex h-full flex-col gap-3">
                  <div className="flex flex-wrap gap-2">
                    <Badge tone="accent">{JOB_TYPE_LABEL[job.type]}</Badge>
                    <Badge tone="neutral">{job.department}</Badge>
                  </div>
                  <h3 className="text-fg text-lg font-semibold">
                    <Link
                      href={`/careers/${job.slug}`}
                      className="hover:text-accent-text underline-offset-2 hover:underline"
                    >
                      {job.title}
                    </Link>
                  </h3>
                  <p className="text-muted flex-1">{job.summary}</p>
                  <div className="text-muted flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarClock aria-hidden size={16} strokeWidth={1.75} />
                      {job.closesOn ? `Closes ${formatDate(job.closesOn)}` : 'Open until filled'}
                    </span>
                    <Link
                      href={`/careers/${job.slug}`}
                      className="text-accent-text inline-flex min-h-11 items-center gap-1 font-semibold"
                      aria-label={`Read and apply: ${job.title}`}
                    >
                      Read and apply <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
                    </Link>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      {page.why.items.length > 0 ? (
        <section aria-labelledby="why-heading" className="flex flex-col gap-4">
          {page.why.eyebrow ? <Eyebrow>{t(page.why.eyebrow)}</Eyebrow> : null}
          <h2 id="why-heading" className="text-title text-fg">
            {t(page.why.title)}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {page.why.items.map((item) => (
              <li key={item.title}>
                <Card className="flex h-full flex-col gap-2">
                  <h3 className="text-fg font-semibold">{t(item.title)}</h3>
                  <p className="text-muted text-sm">{t(item.body)}</p>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Section>
  );
}
