import { z } from 'zod';

import { PASSWORD_MAX_LENGTH } from '../auth/password-policy';

import { emailAddress } from './common';

/** Sign-in and password schemas. Policy strength is checked separately. */

const password = z
  .string()
  .min(1, 'Enter your password.')
  .max(PASSWORD_MAX_LENGTH, 'That password is too long.');

export const staffLoginSchema = z.object({
  email: emailAddress,
  password,
});

export const studentLoginSchema = z.object({
  admissionNumber: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^NHC\/\d{4}\/\d{4}$/,
      'Enter your admission number exactly as printed on your ID card, like NHC/2024/0137.',
    ),
  password,
});

export const forgotPasswordSchema = z.object({ email: emailAddress });

export const resetPasswordSchema = z
  .object({
    token: z
      .string()
      .min(20, 'This reset link is incomplete. Open the link from your email again.'),
    password,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The two passwords do not match.',
  });

export const changePasswordSchema = z
  .object({
    currentPassword: password,
    newPassword: password,
    confirmPassword: z.string(),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The two passwords do not match.',
  })
  .refine((value) => value.newPassword !== value.currentPassword, {
    path: ['newPassword'],
    message: 'Choose a password that is different from your current one.',
  });

export type StaffLoginInput = z.input<typeof staffLoginSchema>;
export type StudentLoginInput = z.input<typeof studentLoginSchema>;
export type ForgotPasswordInput = z.input<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;
