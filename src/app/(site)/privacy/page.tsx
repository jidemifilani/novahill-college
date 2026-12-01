import type { Metadata } from 'next';

import { Card, Eyebrow, Section } from '@/components/ui/surface';
import { getOperations } from '@/server/operations-service';
import { getSchoolProfile } from '@/server/settings-service';
import { getWhatsAppConfig } from '@/server/whatsapp/config';

export const metadata: Metadata = {
  title: 'Privacy notice',
  description: 'How the school collects, uses and protects personal data.',
};

/**
 * A plain-language privacy notice written for the Nigeria Data Protection Act
 * 2023. It is a starting point: the school's data protection officer should
 * review it before launch.
 */
export default async function PrivacyPage() {
  const [school, ops, whatsApp] = await Promise.all([
    getSchoolProfile(),
    getOperations(),
    getWhatsAppConfig(),
  ]);
  const sections = [
    {
      title: 'What we collect',
      body: 'For admissions: the applicant’s name, date of birth, sex, previous school and any medical or learning needs you choose to share, and the parent or guardian’s name, relationship, phone, email and address. For the contact form: your name, email, optional phone and your message. For enrolled students: school records, including assessment scores.',
    },
    {
      title: 'Why we use it',
      body: 'To process applications, to educate and care for enrolled students, to reply to enquiries and to meet our legal duties. We do not sell personal data and we do not use it for advertising.',
    },
    {
      title: 'What we never collect',
      body: 'This website does not use advertising trackers, and it never collects biometric data such as facial images, voice prints or emotional signals. The optional voice search runs in your browser and only sends the words you speak to your browser’s speech service.',
    },
    {
      title: 'If you write to us on WhatsApp',
      body: `An automatic assistant answers first, and staff can read the chat and reply. Messages travel through WhatsApp, which is run by Meta. A parent who connects their account with a one-time code can ask about their own child; those answers are sent to them and are not kept in our copy of the chat, but they stay in WhatsApp on the parent’s phone. Type DISCONNECT to end this at any time.${
        whatsApp.ai.enabled
          ? ' Some general questions are answered with AI by Anthropic, which receives the question and the school’s public information, never a student’s record.'
          : ''
      } Chats are deleted ${ops.messageRetentionMonths} months after the last message.`,
    },
    {
      title: 'Who can see it',
      body: 'Only staff whose role needs it. Every change to a record is written to an audit log that shows who acted and when. Students see only their own published results.',
    },
    {
      title: 'How long we keep it',
      body: `Applications that do not lead to enrolment are anonymised ${ops.applicationRetentionMonths} months after they are made: names, contacts, addresses and notes are erased, and only anonymous figures remain. Contact-form messages are deleted after ${ops.messageRetentionMonths} months. Student records are kept as required for academic transcripts and by law.`,
    },
    {
      title: 'Your rights',
      body: `You may ask to see, correct or delete the personal data we hold about you or your child, or object to how we use it. Write to ${ops.dpoName} at ${ops.dpoEmail} and we will reply within 30 days. If you are not satisfied with our answer, you may complain to the Nigeria Data Protection Commission.`,
    },
  ];

  return (
    <Section className="max-w-3xl pt-14 sm:pt-20">
      <div className="rise-in mb-8 flex flex-col gap-4">
        <Eyebrow>Privacy</Eyebrow>
        <h1 className="text-headline text-fg">How we look after personal data</h1>
        <p className="text-muted text-lg">
          {school.schoolName} is the data controller for information collected on this website,
          under the Nigeria Data Protection Act 2023.
        </p>
      </div>
      <div className="flex flex-col gap-4">
        {sections.map((section) => (
          <Card key={section.title} as="section">
            <h2 className="text-fg text-lg font-semibold">{section.title}</h2>
            <p className="text-muted mt-2">{section.body}</p>
          </Card>
        ))}
      </div>
    </Section>
  );
}
