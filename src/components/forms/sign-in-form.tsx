'use client';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { LogIn } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import { clearPrivateCache } from '@/lib/client/offline-cache';

import { PasswordInput } from './password-field';
import { useFormFeedback } from './use-form-feedback';
import type { StaffLoginInput, StudentLoginInput } from '@/lib/validation/auth';

/**
 * Staff and student sign-in share one component; only the identifier field
 * and the endpoint differ. Server failures (wrong details, lockout) appear in
 * one alert above the button, worded so they never reveal whether an account
 * exists.
 */

type Variant = 'staff' | 'student' | 'parent';

const ENDPOINT: Record<Variant, string> = {
  staff: '/api/auth/staff/login',
  student: '/api/auth/student/login',
  parent: '/api/auth/parent/login',
};

type StaffValues = StaffLoginInput;
type StudentValues = StudentLoginInput;

export const SignInForm = ({ variant, next }: { variant: Variant; next?: string | undefined }) => {
  const router = useRouter();
  // Staff and parents both sign in with an email address.
  const isStaff = variant !== 'student';
  const form = useForm<StaffValues & StudentValues>({
    resolver: lazyResolver(() =>
      import('@/lib/validation/auth').then((module) =>
        isStaff ? module.staffLoginSchema : module.studentLoginSchema,
      ),
    ),
    defaultValues: { email: '', admissionNumber: '', password: '' },
    mode: 'onSubmit',
  });
  const { register, handleSubmit, formState } = form;
  const {
    formError,
    bindAlert,
    onServerError,
    reset: resetFeedback,
  } = useFormFeedback(form.setError);

  const onSubmit = handleSubmit(async (values) => {
    resetFeedback();
    try {
      const body = isStaff
        ? { email: values.email, password: values.password, next }
        : { admissionNumber: values.admissionNumber, password: values.password, next };
      const result = await api.post<{ redirectTo: string; mfaRequired?: boolean }>(
        ENDPOINT[variant],
        body,
      );
      await clearPrivateCache();
      // With two-factor sign-in the password is only the first step.
      if (!result.mfaRequired) toast.success('Signed in');
      router.replace(result.redirectTo);
      router.refresh();
    } catch (error) {
      form.setValue('password', '');
      onServerError(error);
    }
  });

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Could not sign you in">
          {formError}
        </InlineAlert>
      ) : null}
      {isStaff ? (
        <Field
          id="signin-email"
          label={variant === 'parent' ? 'Email' : 'Work email'}
          error={formState.errors.email?.message}
        >
          <Input
            type="email"
            inputMode="email"
            autoComplete="username"
            autoFocus
            {...register('email')}
          />
        </Field>
      ) : (
        <Field
          id="signin-admission"
          label="Admission number"
          hint="As printed on your ID card, for example NHC/2024/0137"
          error={formState.errors.admissionNumber?.message}
        >
          <Input
            autoComplete="username"
            autoCapitalize="characters"
            autoFocus
            {...register('admissionNumber')}
          />
        </Field>
      )}
      <Field id="signin-password" label="Password" error={formState.errors.password?.message}>
        <PasswordInput autoComplete="current-password" {...register('password')} />
      </Field>
      <Button type="submit" size="lg" loading={formState.isSubmitting} className="w-full">
        <LogIn aria-hidden size={20} strokeWidth={1.75} /> Sign in
      </Button>
    </form>
  );
};
