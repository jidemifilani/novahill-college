import { z } from 'zod';

import { emailAddress, honeypot, optionalText, requiredText, uuid } from './common';

/** The termly newsletter (recommendation 58), shared by forms and services. */

export const subscribeSchema = z.object({
  email: emailAddress,
  name: optionalText(120),
  website: honeypot,
});

/** The signed link in confirmation and unsubscribe emails. */
export const newsletterTokenSchema = z.object({
  e: z.string().min(3).max(400),
  t: z.string().regex(/^[0-9a-f]{32}$/),
});

export const issueSchema = z.object({
  subject: requiredText('a subject line', 160, 5),
  intro: requiredText('a short introduction', 4000, 20),
  postIds: z.array(uuid).max(12, 'Choose 12 news posts or fewer.'),
});

export type SubscribeInput = z.input<typeof subscribeSchema>;
export type IssueInput = z.input<typeof issueSchema>;
