/**
 * Notification templates. Each message exists in three forms:
 *
 *  - email: subject and plain-text lines (always sent when an address is known)
 *  - sms: one short text, kept under two SMS segments
 *  - whatsapp: a Meta-approved template name and its {{n}} parameters
 *
 * WhatsApp only delivers business-initiated messages through templates that
 * Meta has approved. `whatsappBody` below is the exact wording to submit for
 * each template name (Category: Utility, Language: English). Until a
 * template is approved, WhatsApp sends fail and SMS is used instead.
 */

export type TemplateKey =
  | 'application_received'
  | 'assessment_scheduled'
  | 'offer_made'
  | 'results_published'
  | 'absence_alert'
  | 'fee_reminder'
  | 'payment_received'
  | 'result_pin'
  | 'result_pin_fees'
  | 'test_message';

export type RenderedMessage = {
  email: { subject: string; lines: string[]; action?: { url: string; label: string } };
  sms: string;
  whatsapp: { name: string; params: string[] };
};

type Params = Record<string, string>;

/** The wording to submit to Meta for each template, with {{n}} placeholders. */
export const WHATSAPP_TEMPLATE_BODIES: Record<Exclude<TemplateKey, 'test_message'>, string> = {
  application_received:
    'Dear {{1}}, {{2}} has received the application for {{3}}. Reference: {{4}}. Check progress any time at {{5}}',
  assessment_scheduled:
    'Dear {{1}}, the entrance assessment for {{2}} at {{3}} is on {{4}}. Details: {{5}}',
  offer_made:
    'Dear {{1}}, good news: {{2}} has offered {{3}} a place. Please accept by {{4}}: {{5}}',
  results_published:
    'Dear {{1}}, the {{2}} report card for {{3}} is now available on the {{4}} parent portal: {{5}}',
  absence_alert:
    'Dear {{1}}, {{2}} was marked absent from {{3}} today, {{4}}. If this is unexpected, please call the school on {{5}}.',
  fee_reminder:
    'Dear {{1}}, {{2}} has an outstanding balance of {{3}} at {{4}}, due {{5}}. Pay online: {{6}}',
  payment_received:
    'Dear {{1}}, {{2}} received your payment of {{3}} for {{4}}. Receipt {{5}}: {{6}}',
  result_pin:
    'Dear {{1}}, thank you for your payment to {{2}}. The result PIN for {{3}}, {{4}}, is {{5}}. Check the result at {{6}}',
  result_pin_fees:
    'Dear {{1}}, thank you for paying the school fees for {{3}} in full. {{2}} gives you the {{4}} result PIN free: {{5}}. Check the result at {{6}} once it is released.',
};

const templates: Record<TemplateKey, (p: Params) => RenderedMessage> = {
  application_received: (p) => ({
    email: {
      subject: `Application received: ${p.reference}`,
      lines: [
        `Dear ${p.guardian},`,
        `Thank you for applying to ${p.school} for ${p.applicant}. Your reference is ${p.reference}.`,
        'Keep this reference to check progress at any time.',
      ],
      action: { url: p.url ?? '', label: 'Check application status' },
    },
    sms: `${p.school}: application for ${p.applicant} received. Ref ${p.reference}. Track: ${p.url}`,
    whatsapp: {
      name: 'nhc_application_received',
      params: [p.guardian ?? '', p.school ?? '', p.applicant ?? '', p.reference ?? '', p.url ?? ''],
    },
  }),
  assessment_scheduled: (p) => ({
    email: {
      subject: `Entrance assessment for ${p.applicant}`,
      lines: [
        `Dear ${p.guardian},`,
        `The entrance assessment for ${p.applicant} is on ${p.when}.`,
        'Please arrive 30 minutes early with a pen, pencil and the application reference.',
      ],
      action: { url: p.url ?? '', label: 'View details' },
    },
    sms: `${p.school}: entrance assessment for ${p.applicant} is on ${p.when}. Details: ${p.url}`,
    whatsapp: {
      name: 'nhc_assessment_scheduled',
      params: [p.guardian ?? '', p.applicant ?? '', p.school ?? '', p.when ?? '', p.url ?? ''],
    },
  }),
  offer_made: (p) => ({
    email: {
      subject: `Offer of admission for ${p.applicant}`,
      lines: [
        `Dear ${p.guardian},`,
        `We are delighted to offer ${p.applicant} a place at ${p.school}.`,
        `Please accept the offer by ${p.deadline}. Your offer letter and next steps are online.`,
      ],
      action: { url: p.url ?? '', label: 'View the offer' },
    },
    sms: `${p.school}: ${p.applicant} has been offered a place. Accept by ${p.deadline}: ${p.url}`,
    whatsapp: {
      name: 'nhc_offer_made',
      params: [p.guardian ?? '', p.school ?? '', p.applicant ?? '', p.deadline ?? '', p.url ?? ''],
    },
  }),
  results_published: (p) => ({
    email: {
      subject: `${p.term} report card for ${p.student}`,
      lines: [
        `Dear ${p.guardian},`,
        `The ${p.term} report card for ${p.student} is now available.`,
        'Sign in to the parent portal to read it, or ask your child to sign in to the student portal.',
      ],
      action: { url: p.url ?? '', label: 'Open the report card' },
    },
    sms: `${p.school}: ${p.student}'s ${p.term} report card is ready. View: ${p.url}`,
    whatsapp: {
      name: 'nhc_results_published',
      params: [p.guardian ?? '', p.term ?? '', p.student ?? '', p.school ?? '', p.url ?? ''],
    },
  }),
  absence_alert: (p) => ({
    email: {
      subject: `${p.student} was absent today`,
      lines: [
        `Dear ${p.guardian},`,
        `${p.student} was marked absent from school today, ${p.date}.`,
        `If this is unexpected, please call the school on ${p.phone} straight away.`,
      ],
    },
    sms: `${p.school}: ${p.student} was marked absent today (${p.date}). If unexpected, call ${p.phone}.`,
    whatsapp: {
      name: 'nhc_absence_alert',
      params: [p.guardian ?? '', p.student ?? '', p.school ?? '', p.date ?? '', p.phone ?? ''],
    },
  }),
  fee_reminder: (p) => ({
    email: {
      subject: `Fees outstanding for ${p.student}`,
      lines: [
        `Dear ${p.guardian},`,
        `${p.student} has an outstanding balance of ${p.balance}, due ${p.due}.`,
        'You can pay online by card, bank transfer or USSD, or at the bursary.',
      ],
      action: { url: p.url ?? '', label: 'Pay online' },
    },
    sms: `${p.school}: ${p.student} owes ${p.balance}, due ${p.due}. Pay: ${p.url}`,
    whatsapp: {
      name: 'nhc_fee_reminder',
      params: [
        p.guardian ?? '',
        p.student ?? '',
        p.balance ?? '',
        p.school ?? '',
        p.due ?? '',
        p.url ?? '',
      ],
    },
  }),
  payment_received: (p) => ({
    email: {
      subject: `Payment received: ${p.receipt}`,
      lines: [
        `Dear ${p.guardian},`,
        `Thank you. We received ${p.amount} for ${p.purpose}.`,
        `Your receipt number is ${p.receipt}.`,
      ],
      action: { url: p.url ?? '', label: 'View the receipt' },
    },
    sms: `${p.school}: received ${p.amount} for ${p.purpose}. Receipt ${p.receipt}: ${p.url}`,
    whatsapp: {
      name: 'nhc_payment_received',
      params: [
        p.guardian ?? '',
        p.school ?? '',
        p.amount ?? '',
        p.purpose ?? '',
        p.receipt ?? '',
        p.url ?? '',
      ],
    },
  }),
  result_pin: (p) => ({
    email: {
      subject: `Result PIN for ${p.student}: ${p.term}`,
      lines: [
        `Dear ${p.guardian},`,
        `Thank you. We received ${p.amount} (receipt ${p.receipt}).`,
        `The result PIN for ${p.student}'s ${p.term} report card is: ${p.pin}`,
        `Serial number: ${p.serial}. Admission number: ${p.admissionNumber}.`,
        `Enter the admission number, the term and this PIN on the result checker at ${p.url}. The PIN works ${p.uses} times, and the result also opens in the student and parent portals.`,
        'Keep the PIN private: anyone with it and the admission number can see the result.',
      ],
      action: { url: p.url ?? '', label: 'Check the result' },
    },
    sms: `${p.school}: result PIN for ${p.student} (${p.term}) is ${p.pin}. Check at ${p.url}`,
    whatsapp: {
      name: 'nhc_result_pin',
      params: [
        p.guardian ?? '',
        p.school ?? '',
        p.student ?? '',
        p.term ?? '',
        p.pin ?? '',
        p.url ?? '',
      ],
    },
  }),
  result_pin_fees: (p) => ({
    email: {
      subject: `Free result PIN for ${p.student}: ${p.term}`,
      lines: [
        `Dear ${p.guardian},`,
        `Thank you for paying ${p.student}'s school fees for ${p.term} in full. As fees are fully paid, the result PIN for this term is free.`,
        `Result PIN: ${p.pin}`,
        `Serial number: ${p.serial}. Admission number: ${p.admissionNumber}.`,
        `Once the results are released, enter the admission number, the term and this PIN at ${p.url}. The PIN works ${p.uses} times, and the report card also opens in the student and parent portals.`,
        'Keep the PIN private: anyone with it and the admission number can see the result.',
      ],
      action: { url: p.url ?? '', label: 'Open the result checker' },
    },
    sms: `${p.school}: fees paid in full, thank you. ${p.student}'s ${p.term} result PIN: ${p.pin}. Check at ${p.url}`,
    whatsapp: {
      name: 'nhc_result_pin_fees',
      params: [
        p.guardian ?? '',
        p.school ?? '',
        p.student ?? '',
        p.term ?? '',
        p.pin ?? '',
        p.url ?? '',
      ],
    },
  }),
  test_message: (p) => ({
    email: {
      subject: `Test message from ${p.school}`,
      lines: ['This is a test from the school website. If you can read it, this channel works.'],
    },
    sms: `${p.school}: test message. This channel works.`,
    // hello_world is the template every WhatsApp Business account starts with.
    whatsapp: { name: 'hello_world', params: [] },
  }),
};

export const renderTemplate = (key: TemplateKey, params: Params): RenderedMessage =>
  templates[key](params);
