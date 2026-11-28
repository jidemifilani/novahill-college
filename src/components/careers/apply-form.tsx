'use client';

import { Send } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert, SuccessMark } from '@/components/ui/feedback';
import { Checkbox, ErrorSummary, Field, Input, Textarea } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { ApiError, api } from '@/lib/client/api';
import type { JobApplicationInput } from '@/lib/validation/community';

const id = (field: string) => `job-${field}`;
const MAX_CV_BYTES = 5 * 1024 * 1024;

type Values = Omit<JobApplicationInput, 'experienceYears' | 'consent'> & {
  experienceYears: string;
  consent: boolean;
};

/** Application with a PDF CV. Fields are checked in the browser; the server checks again. */
export const ApplyForm = ({ slug, jobTitle }: { slug: string; jobTitle: string }) => {
  const [cv, setCv] = useState<File | null>(null);
  const [cvError, setCvError] = useState<string | undefined>();
  const [reference, setReference] = useState<string | null>(null);
  const form = useForm<Values>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/community').then((module) => module.jobApplicationSchema),
    ) as never,
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      qualification: '',
      experienceYears: '',
      coverNote: '',
      consent: false,
      website: '',
    },
    mode: 'onBlur',
  });
  const { register, control, formState, handleSubmit } = form;
  const { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset } =
    useFormFeedback(form.setError);

  const checkCv = (file: File | null) => {
    if (!file) return 'Attach your CV as a PDF.';
    if (file.type && file.type !== 'application/pdf') return 'Attach your CV as a PDF file.';
    if (file.size > MAX_CV_BYTES) return 'Your CV is larger than 5 MB. Save a smaller PDF.';
    return undefined;
  };

  const onSubmit = handleSubmit(
    async (values) => {
      reset();
      const problem = checkCv(cv);
      setCvError(problem);
      if (problem || !cv) return;
      const body = new FormData();
      for (const [key, value] of Object.entries(values)) {
        body.set(key, key === 'consent' ? (value ? 'yes' : '') : String(value ?? ''));
      }
      body.set('cv', cv);
      try {
        const result = await api.upload<{ reference: string }>(
          `/api/public/careers/${slug}/apply`,
          body,
        );
        toast.success('Application sent', { description: `Reference ${result.reference}` });
        setReference(result.reference);
      } catch (error) {
        if (error instanceof ApiError && error.byField.cv) setCvError(error.byField.cv);
        onServerError(error);
      }
    },
    (errors) => {
      setCvError(checkCv(cv));
      onInvalid(errors);
    },
  );

  if (reference) {
    return (
      <div className="rise-in flex flex-col items-center gap-3 py-4 text-center" role="status">
        <SuccessMark />
        <p className="text-fg text-lg font-semibold">Application sent</p>
        <p className="text-muted">
          Thank you for applying to be our {jobTitle}. Your reference is{' '}
          <span className="text-fg font-mono">{reference}</span>; a copy is in your email.
          Shortlisted candidates are contacted for an interview.
        </p>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      <ErrorSummary ref={bindSummary} errors={summary} idFor={id} />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Application not sent">
          {formError}
        </InlineAlert>
      ) : null}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={id('website')}>Leave this field empty</label>
        <input id={id('website')} tabIndex={-1} autoComplete="off" {...register('website')} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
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
          error={formState.errors.lastName?.message}
        >
          <Input autoComplete="family-name" {...register('lastName')} />
        </Field>
      </div>
      <Field id={id('email')} label="Email" required error={formState.errors.email?.message}>
        <Input type="email" inputMode="email" autoComplete="email" {...register('email')} />
      </Field>
      <Field id={id('phone')} label="Phone" required error={formState.errors.phone?.message}>
        <Input type="tel" autoComplete="tel" {...register('phone')} />
      </Field>
      <Field
        id={id('qualification')}
        label="Highest qualification"
        required
        hint="For example B.Sc. (Ed) Mathematics, TRCN registered"
        error={formState.errors.qualification?.message}
      >
        <Input {...register('qualification')} />
      </Field>
      <Field
        id={id('experienceYears')}
        label="Years of experience"
        required
        error={formState.errors.experienceYears?.message}
      >
        <Input inputMode="numeric" {...register('experienceYears')} />
      </Field>
      <Field
        id={id('coverNote')}
        label="Why you would like this post"
        required
        hint="A few paragraphs: your experience and what you would bring."
        error={formState.errors.coverNote?.message}
      >
        <Textarea rows={6} {...register('coverNote')} />
      </Field>
      <Field id={id('cv')} label="CV (PDF, up to 5 MB)" required error={cvError}>
        <Input
          type="file"
          accept="application/pdf,.pdf"
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null;
            setCv(file);
            setCvError(file ? checkCv(file) : undefined);
          }}
        />
      </Field>
      <Controller
        control={control}
        name="consent"
        render={({ field }) => (
          <Checkbox
            id={id('consent')}
            checked={Boolean(field.value)}
            onCheckedChange={(value) => field.onChange(value)}
            error={formState.errors.consent?.message}
            label="I agree that the school may keep my application and CV to consider me for this post. Unsuccessful applications are deleted after the retention period in the privacy notice."
          />
        )}
      />
      <div>
        <Button type="submit" loading={formState.isSubmitting}>
          <Send aria-hidden size={16} strokeWidth={1.75} /> Send application
        </Button>
      </div>
    </form>
  );
};
