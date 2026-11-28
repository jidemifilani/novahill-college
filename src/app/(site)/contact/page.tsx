import type { Metadata } from 'next';
import { Clock, Mail, MapPin, Phone } from 'lucide-react';

import { PhotoFrame } from '@/components/site/photo-slides';
import { WhatsAppButton } from '@/components/site/whatsapp-button';
import { Card, Eyebrow, Section } from '@/components/ui/surface';
import { TOPIC_VALUES, type ContactInput } from '@/lib/validation/public';
import { isLiteRequest } from '@/server/low-data';
import { getSchoolProfile } from '@/server/settings-service';

import { ContactForm } from './contact-form';

export const metadata: Metadata = {
  title: 'Contact us',
  description: 'Send a message, book a school tour or find our address.',
};

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ topic?: string }>;
}) {
  const [school, params, lite] = await Promise.all([
    getSchoolProfile(),
    searchParams,
    isLiteRequest(),
  ]);
  const topic = (TOPIC_VALUES as readonly string[]).includes(params.topic ?? '')
    ? (params.topic as ContactInput['topic'])
    : 'GENERAL';

  return (
    <Section className="pt-14 sm:pt-20">
      <div className="rise-in mb-10 flex max-w-2xl flex-col gap-4">
        <Eyebrow>Contact</Eyebrow>
        <h1 className="text-headline text-fg">
          {topic === 'VISIT' ? 'Book a school tour' : 'How can we help?'}
        </h1>
        <p className="text-muted text-lg">
          {topic === 'VISIT'
            ? 'Tell us which days suit you. Tours run on weekday mornings and on the first Saturday of each month.'
            : 'Send a message and the right person will reply, usually within one working day.'}
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card className="p-6 sm:p-8">
          <ContactForm initialTopic={topic} />
        </Card>
        <div className="flex flex-col gap-4">
          <PhotoFrame
            photoKey="campus-buildings"
            caption="The campus from the playing field"
            sizes="(min-width: 1024px) 33vw, 100vw"
            lite={lite}
            className="aspect-[16/10]"
          />
          <Card holo className="flex flex-col gap-4">
            <h2 className="text-fg text-lg font-semibold">Visit or call</h2>
            <ul className="text-muted flex flex-col gap-3 text-[0.9375rem]">
              <li className="flex gap-3">
                <MapPin
                  aria-hidden
                  size={20}
                  strokeWidth={1.75}
                  className="text-accent-text mt-0.5 shrink-0"
                />
                {school.address}
              </li>
              <li className="flex gap-3">
                <Phone
                  aria-hidden
                  size={20}
                  strokeWidth={1.75}
                  className="text-accent-text mt-0.5 shrink-0"
                />
                <a
                  href={`tel:${school.phone.replace(/\s/g, '')}`}
                  className="hover:text-fg underline-offset-2 hover:underline"
                >
                  {school.phone}
                </a>
              </li>
              <li className="flex gap-3">
                <Mail
                  aria-hidden
                  size={20}
                  strokeWidth={1.75}
                  className="text-accent-text mt-0.5 shrink-0"
                />
                <a
                  href={`mailto:${school.email}`}
                  className="hover:text-fg underline-offset-2 hover:underline"
                >
                  {school.email}
                </a>
              </li>
              <li className="flex gap-3">
                <Clock
                  aria-hidden
                  size={20}
                  strokeWidth={1.75}
                  className="text-accent-text mt-0.5 shrink-0"
                />
                Office hours: Monday to Friday, 7:30 a.m. to 4:00 p.m.
              </li>
            </ul>
          </Card>
          <Card>
            <h2 className="text-fg text-lg font-semibold">Getting here</h2>
            <p className="text-muted mt-2 text-[0.9375rem]">
              We are off Admiralty Way in Lekki Phase 1, five minutes from the Lekki toll gate.
              Visitor parking is inside the main gate; please sign in at reception.
            </p>
          </Card>
        </div>
      </div>
      <WhatsAppButton topic="the school" />
    </Section>
  );
}
