'use client';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { Button, buttonClasses } from '@/components/ui/button';
import { InlineAlert, SuccessMark } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';

import { PasswordChecklist, PasswordInput } from './password-field';
import { useFormFeedback } from './use-form-feedback';
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  ResetPasswordInput,
} from '@/lib/validation/auth';

type Audience = 'staff' | 'parent';

const AUDIENCE = {
  staff: {
    forgotEndpoint: '/api/auth/staff/forgot-password',
    resetEndpoint: '/api/auth/staff/reset-password',
    emailLabel: 'Work email',
    account: 'a staff account',
    login: '/staff/login',
    forgot: '/staff/forgot-password',
  },
  parent: {
    forgotEndpoint: '/api/auth/parent/forgot-password',
    resetEndpoint: '/api/auth/parent/activate',
    emailLabel: 'Email',
    account: 'a parent account',
    login: '/parent/login',
    forgot: '/parent/forgot-password',
  },
} as const;

export const ForgotPasswordForm = ({ audience = 'staff' }: { audience?: Audience }) => {
  const copy = AUDIENCE[audience];
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm<ForgotPasswordInput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/auth').then((module) => module.forgotPasswordSchema),
    ),
    defaultValues: { email: '' },
  });
  const {
    formError,
    bindAlert,
    onServerError,
    reset: resetFeedback,
  } = useFormFeedback(form.setError);

  const onSubmit = form.handleSubmit(async (values) => {
    resetFeedback();
    try {
      await api.post(copy.forgotEndpoint, values);
      setSentTo(values.email);
    } catch (error) {
      onServerError(error);
    }
  });

  if (sentTo) {
    return (
      <div role="status" className="rise-in flex flex-col items-center gap-3 text-center">
        <span className="bg-success-soft text-success grid size-14 place-items-center rounded-full">
          <MailCheck aria-hidden size={24} strokeWidth={1.75} />
        </span>
        <p className="text-fg font-semibold">Check your inbox</p>
        <p className="text-muted text-sm">
          If <strong className="text-fg">{sentTo}</strong> belongs to {copy.account}, a link is on
          its way. A reset link works once and expires in 30 minutes. Check the spam folder too.
        </p>
        <Link href={copy.login} className={buttonClasses('secondary', 'md')}>
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="We could not send the link">
          {formError}
        </InlineAlert>
      ) : null}
      <Field id="forgot-email" label={copy.emailLabel} error={form.formState.errors.email?.message}>
        <Input
          type="email"
          inputMode="email"
          autoComplete="email"
          autoFocus
          {...form.register('email')}
        />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={form.formState.isSubmitting}>
        Email me a reset link
      </Button>
    </form>
  );
};

export const ResetPasswordForm = ({
  token,
  minLength,
  audience = 'staff',
  submitLabel = 'Save new password',
}: {
  token: string;
  minLength: number;
  audience?: Audience;
  submitLabel?: string;
}) => {
  const copy = AUDIENCE[audience];
  const router = useRouter();
  const [done, setDone] = useState(false);
  const form = useForm<ResetPasswordInput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/auth').then((module) => module.resetPasswordSchema),
    ),
    defaultValues: { token, password: '', confirmPassword: '' },
  });
  const {
    summary: feedbackSummary,
    formError,
    bindSummary,
    bindAlert,
    onInvalid,
    onServerError,
    reset: resetFeedback,
  } = useFormFeedback(form.setError);
  const password = useWatch({ control: form.control, name: 'password' });

  const onSubmit = form.handleSubmit(async (values) => {
    resetFeedback();
    try {
      const result = await api.post<{ redirectTo?: string }>(copy.resetEndpoint, values);
      toast.success('Password saved');
      // Parents are signed in straight away; staff sign in again.
      if (audience === 'parent' && result.redirectTo) {
        router.replace(result.redirectTo);
        router.refresh();
        return;
      }
      setDone(true);
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  if (done) {
    return (
      <div role="status" className="rise-in flex flex-col items-center gap-3 text-center">
        <SuccessMark />
        <p className="text-fg font-semibold">Your password has been changed</p>
        <p className="text-muted text-sm">
          For your security we signed you out on every device. Sign in with the new password.
        </p>
        <Link href="/staff/login" className={buttonClasses('primary', 'md')}>
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
      <ErrorSummary
        ref={bindSummary}
        errors={feedbackSummary}
        idFor={(field) => `reset-${field}`}
      />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Password not changed">
          {formError}{' '}
          <Link href={copy.forgot} className="text-accent-text underline">
            Request a new link
          </Link>
        </InlineAlert>
      ) : null}
      <Field
        id="reset-password"
        label="New password"
        error={form.formState.errors.password?.message}
      >
        <PasswordInput autoComplete="new-password" autoFocus {...form.register('password')} />
      </Field>
      <PasswordChecklist password={password} minLength={minLength} />
      <Field
        id="reset-confirmPassword"
        label="Type it again"
        error={form.formState.errors.confirmPassword?.message}
      >
        <PasswordInput autoComplete="new-password" {...form.register('confirmPassword')} />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={form.formState.isSubmitting}>
        {submitLabel}
      </Button>
    </form>
  );
};

export const ChangePasswordForm = ({
  endpoint,
  minLength,
  redirectTo,
  personal,
}: {
  endpoint: string;
  minLength: number;
  redirectTo?: string;
  personal?: string[];
}) => {
  const router = useRouter();
  const [done, setDone] = useState(false);
  const form = useForm<ChangePasswordInput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/auth').then((module) => module.changePasswordSchema),
    ),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });
  const {
    summary: feedbackSummary,
    formError,
    bindSummary,
    bindAlert,
    onInvalid,
    onServerError,
    reset: resetFeedback,
  } = useFormFeedback(form.setError);
  const password = useWatch({ control: form.control, name: 'newPassword' });

  const onSubmit = form.handleSubmit(async (values) => {
    resetFeedback();
    try {
      await api.post(endpoint, values);
      toast.success('Password changed', { description: 'Other devices have been signed out.' });
      form.reset();
      if (redirectTo) {
        router.replace(redirectTo);
        router.refresh();
      } else {
        setDone(true);
      }
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
      {done ? (
        <InlineAlert tone="success" title="Password changed">
          You stay signed in here. Any other devices have been signed out.
        </InlineAlert>
      ) : null}
      <ErrorSummary
        ref={bindSummary}
        errors={feedbackSummary}
        idFor={(field) => `change-${field}`}
      />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Password not changed">
          {formError}
        </InlineAlert>
      ) : null}
      <Field
        id="change-currentPassword"
        label="Current password"
        error={form.formState.errors.currentPassword?.message}
      >
        <PasswordInput autoComplete="current-password" {...form.register('currentPassword')} />
      </Field>
      <Field
        id="change-newPassword"
        label="New password"
        error={form.formState.errors.newPassword?.message}
      >
        <PasswordInput autoComplete="new-password" {...form.register('newPassword')} />
      </Field>
      <PasswordChecklist password={password} minLength={minLength} personal={personal ?? []} />
      <Field
        id="change-confirmPassword"
        label="Type the new password again"
        error={form.formState.errors.confirmPassword?.message}
      >
        <PasswordInput autoComplete="new-password" {...form.register('confirmPassword')} />
      </Field>
      <div>
        <Button type="submit" loading={form.formState.isSubmitting}>
          Change password
        </Button>
      </div>
    </form>
  );
};
