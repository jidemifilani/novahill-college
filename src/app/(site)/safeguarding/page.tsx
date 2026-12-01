import type { Metadata } from 'next';
import { ArrowDown, Mail, ShieldCheck } from 'lucide-react';

import { buttonClasses } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Card, Eyebrow, Section } from '@/components/ui/surface';
import { IntroWithPhoto } from '@/components/site/photo-slides';
import { fillTokens, paragraphsOf } from '@/lib/content/fields';
import { getOperations } from '@/server/operations-service';
import { isLiteRequest } from '@/server/low-data';
import { getSchoolProfile } from '@/server/settings-service';
import { contentTokens, getPageContent, resolveImages } from '@/server/site-content';

import { ConcernForm } from './concern-form';

export const metadata: Metadata = {
  title: 'Safeguarding',
  description: 'How the school keeps children safe, and how to report a concern in confidence.',
};

export default async function SafeguardingPage() {
  const [page, school, ops] = await Promise.all([
    getPageContent('safeguarding'),
    getSchoolProfile(),
    getOperations(),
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
          <div>
            {/* The form sits after the policy; on a phone that is a long scroll. */}
            <a href="#report-heading" className={buttonClasses('primary', 'md')}>
              <ArrowDown aria-hidden size={16} strokeWidth={1.75} /> {t(page.report.title)}
            </a>
          </div>
        </div>
      </IntroWithPhoto>

      <InlineAlert
        tone="danger"
        title="A child in danger right now?"
        live={false}
        className="mb-8 max-w-3xl"
      >
        {t(page.report.emergency)}
      </InlineAlert>

      <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
        <section aria-labelledby="policy-heading" className="flex flex-col gap-6">
          <h2 id="policy-heading" className="text-title text-fg">
            {t(page.policy.title)}
          </h2>
          {page.policy.sections.map((section) => (
            <div key={section.heading} className="flex flex-col gap-2">
              <h3 className="text-fg text-lg font-semibold">{t(section.heading)}</h3>
              {paragraphsOf(t(section.body)).map((text) => (
                <p key={text.slice(0, 40)} className="text-muted leading-relaxed">
                  {text}
                </p>
              ))}
            </div>
          ))}
          {page.policy.reviewed ? (
            <p className="text-subtle text-sm">{t(page.policy.reviewed)}</p>
          ) : null}
        </section>

        <div className="flex flex-col gap-6">
          <Card as="section" aria-labelledby="lead-heading" className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <span className="bg-accent-soft text-accent-text grid size-11 place-items-center rounded-full">
                <ShieldCheck aria-hidden size={20} strokeWidth={1.75} />
              </span>
              <h2 id="lead-heading" className="text-fg text-lg font-semibold">
                Designated safeguarding lead
              </h2>
            </div>
            <p className="text-fg">{ops.safeguardingLeadName || 'The principal'}</p>
            {ops.safeguardingEmail ? (
              <a
                href={`mailto:${ops.safeguardingEmail}`}
                className="text-accent-text inline-flex min-h-11 items-center gap-2 break-all underline-offset-2 hover:underline"
              >
                <Mail aria-hidden size={16} strokeWidth={1.75} /> {ops.safeguardingEmail}
              </a>
            ) : (
              <p className="text-muted text-sm">
                Call the school on {school.phone} and ask for the safeguarding lead.
              </p>
            )}
          </Card>

          <Card as="section" aria-labelledby="report-heading" className="flex flex-col gap-4">
            <h2 id="report-heading" className="text-title text-fg scroll-mt-28">
              {t(page.report.title)}
            </h2>
            <p className="text-muted">{t(page.report.body)}</p>
            <ConcernForm />
          </Card>
        </div>
      </div>
    </Section>
  );
}
