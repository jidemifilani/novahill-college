'use client';

import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert, SuccessMark } from '@/components/ui/feedback';
import { Checkbox, ErrorSummary, Field, Input, Textarea } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import { ALUMNI_OFFER_LABEL } from '@/lib/labels';
import type { AlumniRegistrationInput } from '@/lib/validation/community';
import { ALUMNI_OFFER_VALUES } from '@/lib/validation/values';

const id = (field: string) => `alumni-${field}`;

type Values = Omit<
  AlumniRegistrationInput,
  'graduationYear' | 'storyConsent' | 'contactConsent'
> & {
  graduationYear: string;
  storyConsent: boolean;
  contactConsent: boolean;
};

export const AlumniForm = () => {
  const [done, setDone] = useState(false);
  const form = useForm<Values>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/community').then((module) => module.alumniRegistrationSchema),
    ) as never,
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      graduationYear: '',
      lastClass: '',
      occupation: '',
      city: '',
      story: '',
      storyConsent: false,
      offers: [],
      contactConsent: false,
      website: '',
    },
    mode: 'onBlur',
  });
  const { register, control, formState, handleSubmit } = form;
  const { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset } =
    useFormFeedback(form.setError);

  const onSubmit = handleSubmit(async (values) => {
    reset();
    try {
      await api.post('/api/public/alumni', values);
      toast.success('Thank you for joining');
      setDone(true);
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  if (done) {
    return (
      <div className="rise-in flex flex-col items-center gap-3 py-6 text-center" role="status">
        <SuccessMark />
        <p className="text-fg text-lg font-semibold">Welcome back</p>
        <p className="text-muted max-w-md">
          Thank you. We have emailed you, and a member of staff will confirm your details shortly.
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
        <Field
          id={id('firstName')}
          label="First name"
          required
          error={formState.errors.firstName?.message}
        >
          <Input autoComplete="given-name" {...register('firstName')} />
        </Field>
        <Field
          id={id('lastName')}
          label="Surname"
          required
          hint="The one you had at school, if it has changed"
          error={formState.errors.lastName?.message}
        >
          <Input autoComplete="family-name" {...register('lastName')} />
        </Field>
        <Field id={id('email')} label="Email" required error={formState.errors.email?.message}>
          <Input type="email" inputMode="email" autoComplete="email" {...register('email')} />
        </Field>
        <Field
          id={id('phone')}
          label="Phone"
          hint="Optional"
          error={formState.errors.phone?.message}
        >
          <Input type="tel" autoComplete="tel" {...register('phone')} />
        </Field>
        <Field
          id={id('graduationYear')}
          label="Year you left"
          required
          error={formState.errors.graduationYear?.message}
        >
          <Input inputMode="numeric" placeholder="2015" {...register('graduationYear')} />
        </Field>
        <Field
          id={id('lastClass')}
          label="Last class"
          hint="Optional, e.g. SSS 3 Science"
          error={formState.errors.lastClass?.message}
        >
          <Input {...register('lastClass')} />
        </Field>
        <Field
          id={id('occupation')}
          label="What you do now"
          hint="Optional"
          error={formState.errors.occupation?.message}
        >
          <Input autoComplete="organization-title" {...register('occupation')} />
        </Field>
        <Field id={id('city')} label="City" hint="Optional" error={formState.errors.city?.message}>
          <Input autoComplete="address-level2" {...register('city')} />
        </Field>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-fg mb-2 text-sm font-medium">I could help with (optional)</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {ALUMNI_OFFER_VALUES.map((value) => (
            <label
              key={value}
              className="text-fg flex min-h-11 cursor-pointer items-center gap-3 text-sm"
            >
              <input
                type="checkbox"
                value={value}
                className="accent-accent size-5"
                {...register('offers')}
              />
              {ALUMNI_OFFER_LABEL[value]}
            </label>
          ))}
        </div>
      </fieldset>
      <Field
        id={id('story')}
        label="Your story"
        hint="Optional: what you have done since leaving, and what the school meant to you."
        error={formState.errors.story?.message}
      >
        <Textarea rows={4} {...register('story')} />
      </Field>
      <Controller
        control={control}
        name="storyConsent"
        render={({ field }) => (
          <Checkbox
            id={id('storyConsent')}
            checked={Boolean(field.value)}
            onCheckedChange={(value) => field.onChange(value)}
            label="The school may show my story on this page, with my first name, initial and year group."
          />
        )}
      />
      <Controller
        control={control}
        name="contactConsent"
        render={({ field }) => (
          <Checkbox
            id={id('contactConsent')}
            checked={Boolean(field.value)}
            onCheckedChange={(value) => field.onChange(value)}
            error={formState.errors.contactConsent?.message}
            label="The school may keep my details and contact me about alumni news and events."
          />
        )}
      />
      <div>
        <Button type="submit" loading={formState.isSubmitting}>
          <UserPlus aria-hidden size={16} strokeWidth={1.75} /> Join the alumni network
        </Button>
      </div>
    </form>
  );
};
