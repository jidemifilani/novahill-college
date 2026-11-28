import { z } from 'zod';

import { PASSWORD_MAX_LENGTH } from '../auth/password-policy';

import { emailAddress, optionalPhone, personName, requiredText } from './common';

/** Parent accounts: staff invitations and the parent's own forms. */

export const NOTIFY_CHANNEL_VALUES = ['WHATSAPP', 'SMS', 'EMAIL'] as const;

export const guardianInviteSchema = z.object({
  email: emailAddress,
  firstName: personName("the parent's first name"),
  lastName: personName("the parent's last name"),
  phone: optionalPhone,
  relationship: requiredText('the relationship, for example Mother', 40, 3),
});

const newPassword = z
  .string()
  .min(1, 'Choose a password.')
  .max(PASSWORD_MAX_LENGTH, 'That password is too long.');

export const parentActivateSchema = z
  .object({
    token: z.string().min(20, 'This link is incomplete. Open it from your email again.').max(200),
    password: newPassword,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The two passwords do not match.',
  });

export const parentPreferencesSchema = z.object({
  phone: optionalPhone,
  preferredChannel: z.enum(NOTIFY_CHANNEL_VALUES, 'Choose how you would like to hear from us.'),
  /** The termly email newsletter; left out (older forms) means no change. */
  newsletter: z.boolean().optional(),
});

export type GuardianInviteInput = z.input<typeof guardianInviteSchema>;
export type GuardianInviteOutput = z.output<typeof guardianInviteSchema>;
export type ParentActivateInput = z.input<typeof parentActivateSchema>;
export type ParentPreferencesInput = z.input<typeof parentPreferencesSchema>;
export type ParentPreferencesOutput = z.output<typeof parentPreferencesSchema>;
