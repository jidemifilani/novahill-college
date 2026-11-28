import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { MfaVerifyForm } from '@/components/forms/mfa-verify-form';
import { AuthShell } from '@/components/site/auth-shell';
import { MFA_CHALLENGE_COOKIE } from '@/lib/auth/mfa-cookie';

export const metadata: Metadata = { title: 'Two-factor sign-in', robots: { index: false } };

export default async function StaffVerifyPage() {
  // Without a pending challenge there is nothing to verify: start again.
  if (!(await cookies()).has(MFA_CHALLENGE_COOKIE)) redirect('/staff/login');
  return (
    <AuthShell
      eyebrow="Staff"
      title="Enter your code"
      description="Your password was right. Now confirm it is you with the code from your authenticator app."
      footer={
        <>
          Not you, or started by mistake?{' '}
          <Link
            href="/staff/login"
            className="text-accent-text font-semibold underline underline-offset-2 hover:decoration-2"
          >
            Start again
          </Link>
        </>
      }
    >
      <MfaVerifyForm />
    </AuthShell>
  );
}
