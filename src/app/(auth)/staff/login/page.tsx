import type { Metadata } from 'next';
import Link from 'next/link';

import { SignInForm } from '@/components/forms/sign-in-form';
import { AuthShell } from '@/components/site/auth-shell';

export const metadata: Metadata = { title: 'Staff sign in', robots: { index: false } };

export default async function StaffLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return (
    <AuthShell
      eyebrow="Staff"
      title="Sign in to the staff area"
      description="For teachers, administrators and office staff."
      footer={
        <>
          Are you a student?{' '}
          <Link
            href="/portal/login"
            className="text-accent-text font-semibold underline-offset-2 hover:underline"
          >
            Use the student portal
          </Link>
        </>
      }
    >
      <SignInForm variant="staff" next={next} />
      <Link
        href="/staff/forgot-password"
        className="text-accent-text inline-flex min-h-11 items-center self-center text-sm font-semibold"
      >
        Forgotten your password?
      </Link>
    </AuthShell>
  );
}
