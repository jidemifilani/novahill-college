import type { Metadata } from 'next';
import { Quote } from 'lucide-react';

import { ContentPhoto } from '@/components/site/photo-slides';
import { Card, Eyebrow, Section, Stat } from '@/components/ui/surface';
import { fillTokens } from '@/lib/content/fields';
import { mailDelivers } from '@/lib/mailer';
import { alumniStats, listPublishedStories } from '@/server/alumni-service';
import { isLiteRequest } from '@/server/low-data';
import { getSchoolProfile } from '@/server/settings-service';
import { contentTokens, getPageContent, resolveImages } from '@/server/site-content';

import { AlumniForm } from './alumni-form';

export const metadata: Metadata = {
  title: 'Alumni',
  description: 'Old students: join the alumni network, share your story and support the school.',
};

export default async function AlumniPage() {
  const [page, school, stories, stats, lite] = await Promise.all([
    getPageContent('alumni'),
    getSchoolProfile(),
    listPublishedStories(),
    alumniStats(),
    isLiteRequest(),
  ]);
  const images = await resolveImages(page);
  const t = (value: string) => fillTokens(value, contentTokens(school));

  return (
    <Section className="pt-14 pb-10 sm:pt-20">
      <div className="mb-14 grid items-center gap-8 lg:grid-cols-[1.2fr_1fr]">
        <div className="rise-in flex flex-col gap-4">
          {page.hero.eyebrow ? <Eyebrow>{t(page.hero.eyebrow)}</Eyebrow> : null}
          <h1 className="text-headline text-fg">{t(page.hero.title)}</h1>
          <p className="text-muted text-lg">{t(page.hero.intro)}</p>
          {stats.members > 0 ? (
            <div className="mt-2 grid max-w-sm grid-cols-2 gap-4">
              <Stat label="Alumni registered" value={String(stats.members)} />
              <Stat label="Year groups" value={String(stats.classes)} />
            </div>
          ) : null}
        </div>
        <ContentPhoto
          image={images.get(page.hero.photo)}

          sizes="(min-width: 1024px) 40vw, 100vw"
          lite={lite}
          eager
          className="aspect-[4/3]"
        />
      </div>

      {page.support.items.length > 0 ? (
        <section aria-labelledby="support-heading" className="mb-14 flex flex-col gap-4">
          {page.support.eyebrow ? <Eyebrow>{t(page.support.eyebrow)}</Eyebrow> : null}
          <h2 id="support-heading" className="text-title text-fg">
            {t(page.support.title)}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {page.support.items.map((item) => (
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

      {stories.length > 0 ? (
        <section aria-labelledby="stories-heading" className="mb-14 flex flex-col gap-4">
          {page.stories.eyebrow ? <Eyebrow>{t(page.stories.eyebrow)}</Eyebrow> : null}
          <h2 id="stories-heading" className="text-title text-fg">
            {t(page.stories.title)}
          </h2>
          <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {stories.map((story) => (
              <li key={story.id}>
                <Card as="article" className="flex h-full flex-col gap-3">
                  <Quote aria-hidden size={20} strokeWidth={1.75} className="text-accent-text" />
                  <p className="text-fg flex-1 leading-relaxed">{story.story}</p>
                  <p className="text-muted text-sm">
                    <span className="text-fg font-semibold">{story.name}</span>, class of{' '}
                    {story.graduationYear}
                    {story.occupation ? ` · ${story.occupation}` : ''}
                    {story.city ? `, ${story.city}` : ''}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="signup-heading" className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <div className="flex flex-col gap-3">
          <h2 id="signup-heading" className="text-title text-fg">
            {t(page.signup.title)}
          </h2>
          <p className="text-muted">{t(page.signup.intro)}</p>
        </div>
        <Card className="p-6 sm:p-8">
          <AlumniForm emailOn={mailDelivers()} />
        </Card>
      </section>
    </Section>
  );
}
