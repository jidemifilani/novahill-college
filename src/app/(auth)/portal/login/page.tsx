import type { Metadata } from 'next';
import Link from 'next/link';

import { SignInForm } from '@/components/forms/sign-in-form';
import { AuthShell } from '@/components/site/auth-shell';
import { appMetadata } from '@/lib/app-metadata';
import { redirectIfSignedIn } from '@/lib/auth/guards';
import { safeNext } from '@/lib/safe-next';

export const generateMetadata = async (): Promise<Metadata> => ({
  ...(await appMetadata('students')),
  title: 'Student portal sign in',
  robots: { index: false },
});

export default async function PortalLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  await redirectIfSignedIn('student', safeNext(next, '/portal'));
  return (
    <AuthShell
      eyebrow="Student portal"
      title="Sign in to see your results"
      description="Your first password comes from your form teacher. You will choose your own the first time you sign in."
      footer={
        <>
          Forgotten your password? Ask your form teacher or the Exams office to reset it.{' '}
          <Link
            href="/staff/login"
            className="text-accent-text font-semibold underline underline-offset-2 hover:decoration-2"
          >
            Staff sign in
          </Link>
        </>
      }
    >
      <SignInForm variant="student" next={next} />
    </AuthShell>
  );
}
