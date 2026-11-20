import type { Metadata } from 'next';

import { ForgotPasswordForm } from '@/components/forms/password-forms';
import { AuthShell } from '@/components/site/auth-shell';

export const metadata: Metadata = { title: 'Reset your password', robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      eyebrow="Staff"
      title="Reset your password"
      description="Enter your work email and we will send a link to choose a new password."
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
