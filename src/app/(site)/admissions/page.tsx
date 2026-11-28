import type { Metadata } from 'next';
import { ArrowRight, CheckCircle2, FileCheck2, Wallet } from 'lucide-react';

import { PageHero, SectionHeading } from '@/components/site/blocks';
import { IntentLink, PrefetchNext } from '@/components/site/intent-link';
import { CampusTour } from '@/components/site/campus-tour';
import { LanguageLinks } from '@/components/site/admissions-guide';
import { ContentPhoto } from '@/components/site/photo-slides';
import { Testimonials } from '@/components/site/testimonials';
import { WhatsAppButton } from '@/components/site/whatsapp-button';
import { buttonClasses } from '@/components/ui/button';
import { Accordion } from '@/components/ui/accordion';
import { EmptyState, InlineAlert } from '@/components/ui/feedback';
import { Badge, Card, Section } from '@/components/ui/surface';
import { fillTokens } from '@/lib/content/fields';
import { FEE_FREQUENCY_LABEL, FEE_GROUP_LABEL } from '@/lib/labels';
import { formatNaira } from '@/lib/money';
import { upcomingEvents } from '@/server/content-service';
import { listActiveFees } from '@/server/fee-service';
import { isLiteRequest } from '@/server/low-data';
import { getSchoolProfile } from '@/server/settings-service';
import { contentTokens, getPageContent, resolveImages } from '@/server/site-content';
import { formatDateLong } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Admissions',
  description: 'How to apply, entrance assessment dates, requirements and school fees.',
};

export default async function AdmissionsPage() {
  const [school, fees, events, lite, page] = await Promise.all([
    getSchoolProfile(),
    listActiveFees(),
    upcomingEvents(12),
    isLiteRequest(),
    getPageContent('admissions'),
  ]);
  const images = await resolveImages(page);
  const tokens = contentTokens(school);
  const t = (value: string) => fillTokens(value, tokens);
  const admissionDates = events.filter((event) => event.category === 'ADMISSIONS');
  const groups = (['ALL', 'JUNIOR', 'SENIOR'] as const)
    .map((group) => ({ group, items: fees.filter((fee) => fee.group === group) }))
    .filter((entry) => entry.items.length > 0);

  return (
    <>
      {school.admissionsOpen ? <PrefetchNext href="/admissions/apply" /> : null}
      <PageHero
        aside={
          <ContentPhoto
            image={images.get(page.hero.photo)}
            caption={t(page.hero.photoCaption)}
            sizes="(min-width: 1024px) 40vw, 100vw"
            lite={lite}
            eager
            className="aspect-[4/3]"
          />
        }
        eyebrow={
          school.admissionsOpen ? `Now admitting for ${school.admissionsSession}` : 'Admissions'
        }
        title={t(page.hero.title)}
        actions={
          <>
            {school.admissionsOpen ? (
              <IntentLink href="/admissions/apply" className={buttonClasses('primary', 'lg')}>
                Start an application <ArrowRight aria-hidden size={20} strokeWidth={1.75} />
              </IntentLink>
            ) : (
              <IntentLink
                href="/contact?topic=ADMISSIONS"
                className={buttonClasses('primary', 'lg')}
              >
                Join the waiting list <ArrowRight aria-hidden size={20} strokeWidth={1.75} />
              </IntentLink>
            )}
            <IntentLink
              href="/admissions/status"
              className="text-accent-text inline-flex min-h-11 items-center px-2 font-semibold underline-offset-4 hover:underline"
            >
              Already applied? Check your status
            </IntentLink>
          </>
        }
      >
        <p>{t(page.hero.intro)}</p>
        <LanguageLinks current="en" />
      </PageHero>

      {!school.admissionsOpen ? (
        <Section className="mb-8">
          <InlineAlert tone="warning" title="Online applications are closed for now">
            Contact the admissions office to join the waiting list for the next intake.
          </InlineAlert>
        </Section>
      ) : null}

      <Section labelledBy="steps-heading">
        <SectionHeading
          id="steps-heading"
          eyebrow={t(page.steps.eyebrow)}
          title={t(page.steps.title)}
        />
        <ol className="grid gap-4 md:grid-cols-4">
          {page.steps.items.map((step, index) => (
            <li key={`${index}-${step.title}`}>
              <Card holo={index === 0} className="flex h-full flex-col gap-3">
                <span className="bg-accent text-on-accent grid size-9 place-items-center rounded-full text-sm font-bold">
                  {index + 1}
                </span>
                <h3 className="text-fg font-semibold">{t(step.title)}</h3>
                <p className="text-muted text-sm">{t(step.body)}</p>
              </Card>
            </li>
          ))}
        </ol>
      </Section>

      <CampusTour className="mt-24" />

      <Section labelledBy="dates-heading" className="mt-24">
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="flex flex-col gap-4">
            <h2 id="dates-heading" className="text-title text-fg">
              Key dates
            </h2>
            {admissionDates.length === 0 ? (
              <EmptyState icon={FileCheck2} title="Dates coming soon" className="py-6">
                Assessment dates for the next intake will be announced here.
              </EmptyState>
            ) : (
              <ul className="flex flex-col gap-3">
                {admissionDates.map((event) => (
                  <li key={event.id} className="bg-glass-strong rounded-md px-4 py-3">
                    <p className="text-fg font-semibold">{event.title}</p>
                    <p className="text-muted text-sm">{formatDateLong(event.startsAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="flex flex-col gap-4">
            <h2 className="text-title text-fg">{t(page.requirements.title)}</h2>
            <ul className="flex flex-col gap-2.5">
              {page.requirements.items.map((item, index) => (
                <li key={`${index}-${item}`} className="text-muted flex gap-2.5 text-[0.9375rem]">
                  <CheckCircle2
                    aria-hidden
                    size={20}
                    strokeWidth={1.75}
                    className="text-success mt-0.5 shrink-0"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </Section>

      <Section labelledBy="fees-heading" id="fees" className="mt-24 scroll-mt-28">
        <SectionHeading
          id="fees-heading"
          eyebrow={t(page.fees.eyebrow)}
          title={`School fees for ${school.admissionsSession}`}
        >
          {t(page.fees.intro)}
        </SectionHeading>
        {groups.length === 0 ? (
          <Card>
            <EmptyState icon={Wallet} title="Fees will be published soon">
              Call the admissions office for the current fee schedule.
            </EmptyState>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {groups.map(({ group, items }) => (
              <Card key={group} className="flex flex-col gap-3">
                <Badge tone={group === 'ALL' ? 'gold' : 'accent'}>{FEE_GROUP_LABEL[group]}</Badge>
                <ul className="divide-line flex flex-col divide-y">
                  {items.map((fee) => (
                    <li key={fee.id} className="flex items-start justify-between gap-4 py-3">
                      <div>
                        <p className="text-fg font-medium">{fee.label}</p>
                        {fee.note ? <p className="text-subtle text-sm">{fee.note}</p> : null}
                      </div>
                      <p className="text-right">
                        <span className="text-fg font-semibold tabular-nums">
                          {formatNaira(fee.amountKobo)}
                        </span>
                        <span className="text-subtle block text-xs">
                          {FEE_FREQUENCY_LABEL[fee.frequency]}
                        </span>
                      </p>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        )}
      </Section>

      <Testimonials className="mt-24" title="Parents on choosing us" />

      <Section labelledBy="faq-heading" className="mt-24">
        <SectionHeading id="faq-heading" eyebrow={t(page.faq.eyebrow)} title={t(page.faq.title)} />
        <div className="max-w-3xl">
          <Accordion
            name="admission-faq"
            items={page.faq.items.map((item, index) => ({
              id: String(index),
              question: t(item.question),
              answer: <p>{t(item.answer)}</p>,
            }))}
          />
        </div>
      </Section>
      <WhatsAppButton />
    </>
  );
}
