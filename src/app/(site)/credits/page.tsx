import type { Metadata } from 'next';
import { ExternalLink } from 'lucide-react';

import { ServerImage } from '@/components/ui/server-image';
import { Eyebrow, Section } from '@/components/ui/surface';
import { photo, PHOTO_KEYS } from '@/content/photos';
import { imageQuality } from '@/lib/low-data';
import { isLiteRequest } from '@/server/low-data';
import { listCreditedMedia } from '@/server/media-service';

export const metadata: Metadata = {
  title: 'Photo credits',
  description: 'Who took the photographs on this website, and the licences they are shared under.',
};

/**
 * Attribution for every photo on the public pages, as the Creative Commons
 * licences require (title, author, source, licence). Gallery photos carry
 * their own credit in the photo viewer.
 */
export default async function CreditsPage() {
  const [lite, uploaded] = await Promise.all([isLiteRequest(), listCreditedMedia()]);
  return (
    <Section className="pt-14 pb-16 sm:pt-20">
      <div className="rise-in mb-10 flex max-w-3xl flex-col gap-4">
        <Eyebrow>Credits</Eyebrow>
        <h1 className="text-headline text-fg">Photo credits</h1>
        <p className="text-muted text-lg">
          The photographs on this sample website are shared on Wikimedia Commons by the people
          below, under the licences shown. They show students and events at other schools, most of
          them in Nigeria. Photos are resized, and some are cropped, to fit the pages. Photos in the
          gallery show their credit under each picture.
        </p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PHOTO_KEYS.map((key) => {
          const { image, alt, credit } = photo(key);
          return (
            <li key={key} className="glass flex gap-4 rounded-lg p-3">
              <ServerImage
                src={image}
                alt=""
                sizes="96px"
                quality={imageQuality(lite)}
                className="size-24 shrink-0 rounded-md object-cover"
              />
              <div className="flex min-w-0 flex-col gap-1 text-sm">
                <p className="text-fg font-semibold">{alt}</p>
                <p className="text-muted">
                  “{credit.title}” by {credit.author}
                </p>
                <p className="flex flex-wrap gap-x-3">
                  <a
                    href={credit.licenseUrl}
                    target="_blank"
                    rel="noopener noreferrer license"
                    className="text-accent-text inline-flex min-h-11 items-center underline-offset-2 hover:underline"
                  >
                    {credit.license}
                  </a>
                  <a
                    href={credit.source}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent-text inline-flex min-h-11 items-center gap-1 underline-offset-2 hover:underline"
                  >
                    Source <ExternalLink aria-hidden size={16} strokeWidth={1.75} />
                    <span className="sr-only"> for {credit.title} (Wikimedia Commons)</span>
                  </a>
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      {uploaded.length > 0 ? (
        <section aria-labelledby="uploaded-credits" className="mt-12 flex flex-col gap-4">
          <h2 id="uploaded-credits" className="text-title text-fg">
            Pictures added by the school
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {uploaded.map((item) => (
              <li key={item.id} className="glass flex gap-4 rounded-lg p-3">
                <ServerImage
                  src={`/files/${item.fileId}`}
                  alt=""
                  width={item.width}
                  height={item.height}
                  sizes="96px"
                  quality={imageQuality(lite)}
                  className="size-24 shrink-0 rounded-md object-cover"
                />
                <div className="flex min-w-0 flex-col gap-1 text-sm">
                  <p className="text-fg font-semibold">{item.altText}</p>
                  <p className="text-muted">{item.credit}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Section>
  );
}
