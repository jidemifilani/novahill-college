import type { Metadata } from 'next';

import { ForgotPasswordForm } from '@/components/forms/password-forms';
import { AuthShell } from '@/components/site/auth-shell';
import { EmailOff } from '@/components/site/email-off';
import { mailDelivers } from '@/lib/mailer';

export const metadata: Metadata = { title: 'Parent password help', robots: { index: false } };

export default function ParentForgotPasswordPage() {
  return (
    <AuthShell
      eyebrow="Parents"
      title="Get a new link"
      description="Enter the email the school has for you. We will send a link to choose a password, or a fresh invitation if you have not activated your account yet."
    >
      {mailDelivers() ? (
        <ForgotPasswordForm audience="parent" />
      ) : (
        <EmailOff>We cannot email a link to choose a password at the moment.</EmailOff>
      )}
    </AuthShell>
  );
}
