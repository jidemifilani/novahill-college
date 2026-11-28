import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

import { InlineAlert } from '@/components/ui/feedback';
import { Badge, Card, Eyebrow, Section } from '@/components/ui/surface';
import { paragraphsOf } from '@/lib/content/fields';
import { JOB_TYPE_LABEL } from '@/lib/labels';
import { formatDate } from '@/lib/utils';
import { getJobForPublic } from '@/server/careers-service';

import { ApplyForm } from '@/components/careers/apply-form';

type Params = { params: Promise<{ slug: string }> };

const load = async (slug: string) =>
  /^[a-z0-9-]{1,120}$/.test(slug) ? getJobForPublic(slug) : null;

export const generateMetadata = async ({ params }: Params): Promise<Metadata> => {
  const job = await load((await params).slug);
  return job
    ? { title: `${job.title}: careers`, description: job.summary }
    : { title: 'Vacancy not found' };
};

export default async function JobPage({ params }: Params) {
  const job = await load((await params).slug);
  if (!job) notFound();

  return (
    <Section className="pt-10 pb-10 sm:pt-14">
      <Link
        href="/careers"
        transitionTypes={['nav-back']}
        className="text-muted hover:text-fg mb-6 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium"
      >
        <ArrowLeft aria-hidden size={16} strokeWidth={1.75} /> All vacancies
      </Link>
      <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <article className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <Eyebrow>{job.department}</Eyebrow>
            <h1 className="text-headline text-fg">{job.title}</h1>
            <div className="flex flex-wrap gap-2">
              <Badge tone="accent">{JOB_TYPE_LABEL[job.type]}</Badge>
              <Badge tone={job.open ? 'success' : 'neutral'}>
                {job.open
                  ? job.closesOn
                    ? `Closes ${formatDate(job.closesOn)}`
                    : 'Open until filled'
                  : 'Closed'}
              </Badge>
              {job.salaryNote ? <Badge tone="gold">{job.salaryNote}</Badge> : null}
            </div>
            <p className="text-muted text-lg">{job.summary}</p>
          </div>
          <section aria-labelledby="role-heading" className="flex flex-col gap-3">
            <h2 id="role-heading" className="text-title text-fg">
              The role
            </h2>
            {paragraphsOf(job.description).map((text) => (
              <p key={text.slice(0, 40)} className="text-fg leading-relaxed">
                {text}
              </p>
            ))}
          </section>
          <section aria-labelledby="needs-heading" className="flex flex-col gap-3">
            <h2 id="needs-heading" className="text-title text-fg">
              What you need
            </h2>
            <ul className="text-fg flex list-disc flex-col gap-1.5 pl-5">
              {job.requirements
                .split('\n')
                .map((line) => line.replace(/^[-*•]\s*/, '').trim())
                .filter(Boolean)
                .map((line) => (
                  <li key={line.slice(0, 40)}>{line}</li>
                ))}
            </ul>
          </section>
        </article>
        <aside aria-labelledby="apply-heading">
          <Card className="flex flex-col gap-4 lg:sticky lg:top-28">
            <h2 id="apply-heading" className="text-title text-fg">
              Apply for this post
            </h2>
            {job.open ? (
              <ApplyForm slug={job.slug} jobTitle={job.title} />
            ) : (
              <InlineAlert tone="info" title="This vacancy has closed" live={false}>
                It no longer takes applications. See the{' '}
                <Link href="/careers" className="text-accent-text underline underline-offset-2">
                  current vacancies
                </Link>
                .
              </InlineAlert>
            )}
          </Card>
        </aside>
      </div>
    </Section>
  );
}
