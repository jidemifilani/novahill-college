import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Languages, Phone } from 'lucide-react';

import { buttonClasses } from '@/components/ui/button';
import { Card, Eyebrow, Section } from '@/components/ui/surface';
import { fillTokens } from '@/lib/content/fields';
import { getSchoolProfile } from '@/server/settings-service';
import { contentTokens, getPageContent } from '@/server/site-content';

/**
 * The admissions guide in Yoruba, Hausa or Igbo (recommendation 59). All
 * text comes from the website editor; the forms themselves stay in English,
 * and the page says so.
 */

export const GUIDE_LANGUAGES = [
  { code: 'en', label: 'English', href: '/admissions' },
  { code: 'yo', label: 'Yorùbá', href: '/admissions/yoruba', key: 'admissionsYoruba' },
  { code: 'ha', label: 'Hausa', href: '/admissions/hausa', key: 'admissionsHausa' },
  { code: 'ig', label: 'Asụsụ Igbo', href: '/admissions/igbo', key: 'admissionsIgbo' },
] as const;

type GuideKey = 'admissionsYoruba' | 'admissionsHausa' | 'admissionsIgbo';
type GuideCode = 'yo' | 'ha' | 'ig';

/** Links to the same guide in each language, labelled in that language. */
export const LanguageLinks = ({
  current,
}: {
  current: (typeof GUIDE_LANGUAGES)[number]['code'];
}) => (
  <nav aria-label="Languages" className="flex flex-wrap items-center gap-x-1 gap-y-1 text-sm">
    <Languages aria-hidden size={16} strokeWidth={1.75} className="text-muted mr-1" />
    {GUIDE_LANGUAGES.map((language) =>
      language.code === current ? (
        <span
          key={language.code}
          lang={language.code}
          aria-current="page"
          className="text-fg px-2 font-semibold"
        >
          {language.label}
        </span>
      ) : (
        <Link
          key={language.code}
          href={language.href}
          lang={language.code}
          hrefLang={language.code}
          className="text-accent-text inline-flex min-h-11 items-center px-2 underline-offset-2 hover:underline"
        >
          {language.label}
        </Link>
      ),
    )}
  </nav>
);

const alternates = {
  languages: Object.fromEntries(GUIDE_LANGUAGES.map((language) => [language.code, language.href])),
};

export const guideMetadata = async (key: GuideKey, code: GuideCode): Promise<Metadata> => {
  const [page, school] = await Promise.all([getPageContent(key), getSchoolProfile()]);
  const title = fillTokens(page.intro.title, contentTokens(school));
  return {
    title,
    description: fillTokens(page.intro.body, contentTokens(school)).slice(0, 160),
    alternates: { ...alternates, canonical: GUIDE_LANGUAGES.find((l) => l.code === code)?.href },
    openGraph: { locale: code },
  };
};

export const AdmissionsGuide = async ({
  pageKey,
  lang,
}: {
  pageKey: GuideKey;
  lang: GuideCode;
}) => {
  const [page, school] = await Promise.all([getPageContent(pageKey), getSchoolProfile()]);
  const t = (value: string) => fillTokens(value, contentTokens(school));
  const tel = school.phone.replace(/[^+0-9]/g, '');

  return (
    // The whole guide is marked with its language, so screen readers pronounce it properly.
    <div lang={lang}>
      <Section className="pt-14 pb-10 sm:pt-20">
        <div className="rise-in mb-10 flex max-w-3xl flex-col gap-4">
          <LanguageLinks current={lang} />
          <Eyebrow>{school.schoolName}</Eyebrow>
          <h1 className="text-headline text-fg">{t(page.intro.title)}</h1>
          <p className="text-muted text-lg">{t(page.intro.body)}</p>
          <Link
            href="/admissions"
            lang="en"
            hrefLang="en"
            className="text-accent-text inline-flex min-h-11 items-center self-start underline-offset-2 hover:underline"
          >
            {t(page.intro.english)}
          </Link>
        </div>

        <section aria-labelledby="guide-steps" className="mb-12 flex flex-col gap-4">
          <h2 id="guide-steps" className="text-title text-fg">
            {t(page.steps.title)}
          </h2>
          <ol className="grid gap-4 md:grid-cols-2">
            {page.steps.items.map((step, index) => (
              <li key={step.title}>
                <Card className="flex h-full gap-4">
                  <span className="bg-accent-soft text-accent-text grid size-11 shrink-0 place-items-center rounded-full font-semibold tabular-nums">
                    {index + 1}
                  </span>
                  <div className="flex flex-col gap-1">
                    <h3 className="text-fg font-semibold">{t(step.title)}</h3>
                    <p className="text-muted">{t(step.body)}</p>
                  </div>
                </Card>
              </li>
            ))}
          </ol>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section aria-labelledby="guide-bring" className="flex flex-col gap-3">
            <h2 id="guide-bring" className="text-title text-fg">
              {t(page.bring.title)}
            </h2>
            <ul className="text-fg flex list-disc flex-col gap-2 pl-5">
              {page.bring.items.map((item) => (
                <li key={item}>{t(item)}</li>
              ))}
            </ul>
            <h2 className="text-title text-fg mt-6">{t(page.fees.title)}</h2>
            <p className="text-muted">{t(page.fees.body)}</p>
            <Link
              href="/admissions#fees"
              className="text-accent-text inline-flex min-h-11 items-center self-start underline-offset-2 hover:underline"
            >
              {t(page.fees.link)}
            </Link>
          </section>
          <Card
            as="section"
            aria-labelledby="guide-help"
            className="flex flex-col gap-4 self-start"
          >
            <h2 id="guide-help" className="text-title text-fg">
              {t(page.help.title)}
            </h2>
            <p className="text-muted">{t(page.help.body)}</p>
            <div className="flex flex-wrap gap-2">
              {school.admissionsOpen ? (
                <Link href="/admissions/apply" className={buttonClasses('primary', 'md')}>
                  {t(page.help.apply)} <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
                </Link>
              ) : null}
              <a href={`tel:${tel}`} className={buttonClasses('secondary', 'md')}>
                <Phone aria-hidden size={16} strokeWidth={1.75} /> {t(page.help.call)}:{' '}
                {school.phone}
              </a>
            </div>
            <p className="text-muted text-sm">{t(page.help.applyNote)}</p>
          </Card>
        </div>
      </Section>
    </div>
  );
};
