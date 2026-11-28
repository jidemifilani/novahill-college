'use client';

import { MailPlus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert, SuccessMark } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input } from '@/components/ui/form';
import { api } from '@/lib/client/api';
import type { SubscribeInput } from '@/lib/validation/newsletter';

const id = (field: string) => `newsletter-${field}`;

export const SubscribeForm = () => {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm<SubscribeInput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/newsletter').then((module) => module.subscribeSchema),
    ),
    defaultValues: { email: '', name: '', website: '' },
    mode: 'onBlur',
  });
  const { register, formState, handleSubmit } = form;
  const { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset } =
    useFormFeedback(form.setError);

  const onSubmit = handleSubmit(async (values) => {
    reset();
    try {
      await api.post('/api/public/newsletter', values);
      setSentTo(values.email);
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  if (sentTo) {
    return (
      <div className="rise-in flex flex-col items-center gap-3 py-6 text-center" role="status">
        <SuccessMark />
        <p className="text-fg text-lg font-semibold">Check your email</p>
        <p className="text-muted max-w-md">
          We sent a confirmation link to {sentTo}. Press it to start receiving the newsletter.
        </p>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
      <ErrorSummary ref={bindSummary} errors={summary} idFor={id} />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Not sent">
          {formError}
        </InlineAlert>
      ) : null}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={id('website')}>Leave this field empty</label>
        <input id={id('website')} tabIndex={-1} autoComplete="off" {...register('website')} />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id={id('email')} label="Email" required error={formState.errors.email?.message}>
          <Input type="email" inputMode="email" autoComplete="email" {...register('email')} />
        </Field>
        <Field
          id={id('name')}
          label="Your name"
          hint="Optional"
          error={formState.errors.name?.message}
        >
          <Input autoComplete="name" {...register('name')} />
        </Field>
      </div>
      <div>
        <Button type="submit" loading={formState.isSubmitting}>
          <MailPlus aria-hidden size={16} strokeWidth={1.75} /> Subscribe
        </Button>
      </div>
    </form>
  );
};
