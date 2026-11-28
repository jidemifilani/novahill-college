import { Quote } from 'lucide-react';

import { RevealGroup, RevealItem } from '@/components/motion/reveal';
import { SectionHeading } from '@/components/site/blocks';
import { Card, Section } from '@/components/ui/surface';
import { listPublishedTestimonials } from '@/server/showcase-service';

/**
 * Words from families, shown only with their consent. Renders nothing until
 * the school has added some, so a new site never shows placeholder praise.
 */
export const Testimonials = async ({
  take = 3,
  className,
  title = 'What families say',
}: {
  take?: number;
  className?: string;
  title?: string;
}) => {
  const rows = await listPublishedTestimonials(take);
  if (rows.length === 0) return null;
  return (
    <Section labelledBy="testimonials-heading" className={className}>
      <SectionHeading id="testimonials-heading" eyebrow="In their words" title={title} />
      <RevealGroup className="grid gap-4 md:grid-cols-3">
        {rows.map((row) => (
          <RevealItem key={row.id}>
            <Card className="flex h-full flex-col gap-4">
              <Quote aria-hidden size={24} strokeWidth={1.75} className="text-accent-text" />
              <figure className="flex flex-1 flex-col justify-between gap-4">
                <blockquote className="text-fg leading-relaxed">“{row.quote}”</blockquote>
                <figcaption className="text-sm">
                  <span className="text-fg block font-semibold">{row.name}</span>
                  <span className="text-muted">{row.role}</span>
                </figcaption>
              </figure>
            </Card>
          </RevealItem>
        ))}
      </RevealGroup>
    </Section>
  );
};
