import type { Metadata } from 'next';

import { InlineAlert } from '@/components/ui/feedback';
import { Card, Eyebrow, Section } from '@/components/ui/surface';

import { LinkAction } from '../link-action';

export const metadata: Metadata = { title: 'Confirm your subscription', robots: { index: false } };

export default async function NewsletterLinkPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string; t?: string }>;
}) {
  const { e = '', t = '' } = await searchParams;
  const valid = /^[A-Za-z0-9_-]{3,400}$/.test(e) && /^[0-9a-f]{32}$/.test(t);
  return (
    <Section className="max-w-2xl pt-14 pb-10 sm:pt-20">
      <div className="mb-6 flex flex-col gap-3">
        <Eyebrow>Newsletter</Eyebrow>
        <h1 className="text-headline text-fg">Confirm your subscription</h1>
        <p className="text-muted">Press the button to start receiving the termly newsletter.</p>
      </div>
      <Card>
        {valid ? (
          <LinkAction
            endpoint="/api/public/newsletter/confirm"
            e={e}
            t={t}
            label="Confirm my subscription"
            done={{
              title: 'You are subscribed',
              body: 'The next newsletter will reach you at the end of term. Every issue has an unsubscribe link.',
            }}
          />
        ) : (
          <InlineAlert tone="warning" title="This link is incomplete" live={false}>
            Copy the whole link from the email into your browser.
          </InlineAlert>
        )}
      </Card>
    </Section>
  );
}
