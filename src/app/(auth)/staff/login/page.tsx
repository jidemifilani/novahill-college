import type { Metadata } from 'next';
import Link from 'next/link';

import { SignInForm } from '@/components/forms/sign-in-form';
import { AuthShell } from '@/components/site/auth-shell';
import { buttonClasses } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { appMetadata } from '@/lib/app-metadata';
import { redirectIfSignedIn } from '@/lib/auth/guards';
import { enabledProviders } from '@/lib/auth/oidc';
import { safeNext } from '@/lib/safe-next';

export const generateMetadata = async (): Promise<Metadata> => ({
  ...(await appMetadata('staff')),
  title: 'Staff sign in',
  robots: { index: false },
});

/** Why a single sign-on came back here, in words that say what to do next. */
const SSO_MESSAGES: Record<string, string> = {
  cancelled: 'Sign-in was cancelled. Try again, or use your email and password.',
  expired: 'That sign-in took too long, or was started in another browser. Please start it again.',
  'no-account':
    'That account is not linked to a staff account here. Use your school email, or ask the school administrator to create your account.',
  domain: 'Use your school work account, not a personal one.',
  suspended: 'This staff account is suspended. Please speak to the school administrator.',
  locked:
    'Too many unsuccessful sign-in attempts. Sign-in is paused for about 15 minutes for your security.',
  unavailable: 'That sign-in option is not switched on.',
  failed: 'We could not complete that sign-in. Try again, or use your email and password.',
};

export default async function StaffLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; sso?: string }>;
}) {
  const { next, sso } = await searchParams;
  await redirectIfSignedIn('staff', safeNext(next, '/admin'));
  const providers = enabledProviders();
  const ssoMessage = sso ? (SSO_MESSAGES[sso] ?? SSO_MESSAGES.failed) : null;
  const nextParam = `?next=${encodeURIComponent(safeNext(next, '/admin'))}`;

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
            className="text-accent-text font-semibold underline underline-offset-2 hover:decoration-2"
          >
            Use the student portal
          </Link>
        </>
      }
    >
      {ssoMessage ? (
        <InlineAlert tone="danger" title="Not signed in">
          {ssoMessage}
        </InlineAlert>
      ) : null}
      {providers.length > 0 ? (
        <div className="flex flex-col gap-3">
          {providers.map((provider) => (
            // A plain link: the route answers with a redirect to the provider.
            <a
              key={provider.id}
              href={`/api/auth/staff/sso/${provider.id}/start${nextParam}`}
              className={buttonClasses('secondary', 'lg', 'w-full')}
            >
              Continue with {provider.label}
            </a>
          ))}
          <p className="text-subtle flex items-center gap-3 text-xs tracking-widest uppercase before:h-px before:flex-1 before:bg-current/20 after:h-px after:flex-1 after:bg-current/20">
            or use your password
          </p>
        </div>
      ) : null}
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
