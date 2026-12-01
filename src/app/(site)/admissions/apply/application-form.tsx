'use client';

import { ArrowRight, Copy } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Controller, lazySchema, useForm, useWatch } from '@/components/forms/form-lite';

import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button, buttonClasses } from '@/components/ui/button';
import { InlineAlert, SuccessMark } from '@/components/ui/feedback';
import { Checkbox, ErrorSummary, Field, Input, Select, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { trackGoal } from '@/lib/client/analytics';
import { api } from '@/lib/client/api';
import { CLASS_LEVEL_LABEL, CLASS_LEVELS, NIGERIAN_STATES, STREAM_LABEL } from '@/lib/form-options';
import type { ApplicationInput } from '@/lib/validation/public';

const id = (field: string) => `apply-${field}`;

const DEFAULTS: ApplicationInput = {
  entryLevel: 'JSS1',
  preferredStream: 'GENERAL',
  firstName: '',
  middleName: '',
  lastName: '',
  gender: '' as ApplicationInput['gender'],
  dateOfBirth: '',
  previousSchool: '',
  lastClassCompleted: '',
  guardianName: '',
  guardianRelationship: '',
  guardianPhone: '',
  guardianEmail: '',
  address: '',
  stateOfOrigin: '',
  medicalNotes: '',
  howHeard: '',
  consent: false as unknown as true,
  website: '',
};

const Fieldset = ({
  legend,
  description,
  children,
}: {
  legend: string;
  description?: string;
  children: React.ReactNode;
}) => (
  <fieldset className="flex flex-col gap-5">
    <legend className="mb-1">
      <span className="text-title text-fg block font-semibold">{legend}</span>
      {description ? <span className="text-muted mt-1 block text-sm">{description}</span> : null}
    </legend>
    {children}
  </fieldset>
);

export const ApplicationForm = ({ session, emailOn }: { session: string; emailOn: boolean }) => {
  const router = useRouter();
  const [reference, setReference] = useState<string | null>(null);
  const successRef = useRef<HTMLHeadingElement>(null);

  const form = useForm<ApplicationInput>({
    shouldFocusError: false,
    resolver: lazySchema(() =>
      import('@/lib/validation/public').then((module) => module.applicationSchema),
    ),
    defaultValues: DEFAULTS,
    mode: 'onBlur',
    reValidateMode: 'onChange',
  });
  const { register, handleSubmit, control, setValue, formState } = form;
  const { errors, isSubmitting } = formState;
  const {
    summary: feedbackSummary,
    formError,
    bindSummary,
    bindAlert,
    onInvalid,
    onServerError,
    reset: resetFeedback,
  } = useFormFeedback(form.setError);

  const entryLevel = useWatch({ control, name: 'entryLevel' });
  const senior = entryLevel.startsWith('SSS');

  // Junior entry has one curriculum; keep the stream consistent with the level.
  useEffect(() => {
    const current = form.getValues('preferredStream');
    if (!senior && current !== 'GENERAL') setValue('preferredStream', 'GENERAL');
    if (senior && current === 'GENERAL') setValue('preferredStream', 'SCIENCE');
  }, [senior, setValue, form]);

  useEffect(() => {
    if (reference) {
      successRef.current?.focus();
      router.prefetch('/admissions/status');
    }
  }, [reference, router]);

  const onSubmit = handleSubmit(async (values) => {
    resetFeedback();
    try {
      const result = await api.post<{ reference: string }>('/api/public/applications', values);
      toast.success('Application submitted', { description: `Reference ${result.reference}` });
      trackGoal('Application submitted', { class: values.entryLevel });
      setReference(result.reference);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      onServerError(error);
      toast.error('Your application was not sent', {
        description: 'Check the message on the form and try again.',
      });
    }
  }, onInvalid);

  if (reference) {
    return (
      <Card
        holo
        className="rise-in flex flex-col items-center gap-5 rounded-xl p-8 text-center sm:p-12"
      >
        <SuccessMark />
        <h2 ref={successRef} tabIndex={-1} className="text-headline text-fg outline-none">
          Application received
        </h2>
        <p className="text-muted max-w-xl">
          Thank you. {emailOn ? 'We have emailed a confirmation to the address you gave. ' : ''}
          {emailOn ? 'Keep' : 'Write down or screenshot'} this reference number: you need it with
          your email address to check progress.
        </p>
        <div className="glass-strong flex items-center gap-3 rounded-lg px-5 py-3">
          <span
            className="text-fg text-2xl font-bold tracking-wider tabular-nums"
            data-testid="application-reference"
          >
            {reference}
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Copy reference number"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(reference);
                toast.success('Reference copied');
              } catch {
                toast.error('Copy did not work. Please write the reference down.');
              }
            }}
          >
            <Copy aria-hidden size={20} strokeWidth={1.75} />
          </Button>
        </div>
        <Link
          href={`/admissions/status?reference=${encodeURIComponent(reference)}`}
          className={buttonClasses('primary', 'lg')}
        >
          Track this application <ArrowRight aria-hidden size={20} strokeWidth={1.75} />
        </Link>
      </Card>
    );
  }

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className="flex flex-col gap-8"
      aria-describedby="apply-intro"
    >
      <p id="apply-intro" className="text-muted text-sm">
        Applying for the {session} session. Fields marked required must be completed. It takes about
        ten minutes.
      </p>

      <ErrorSummary ref={bindSummary} errors={feedbackSummary} idFor={id} />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="We could not submit your application">
          {formError}
        </InlineAlert>
      ) : null}

      {/* Honeypot: hidden from people and assistive technology. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={id('website')}>Leave this field empty</label>
        <input id={id('website')} tabIndex={-1} autoComplete="off" {...register('website')} />
      </div>

      <Card className="flex flex-col gap-8 p-6 sm:p-8">
        <Fieldset
          legend="The class"
          description="Most families apply for JSS 1 or SSS 1. Other classes depend on space."
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              id={id('entryLevel')}
              label="Class applying for"
              required
              error={errors.entryLevel?.message}
            >
              <Select {...register('entryLevel')}>
                {CLASS_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {CLASS_LEVEL_LABEL[level]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              id={id('preferredStream')}
              label="Preferred stream"
              required
              hint={
                senior
                  ? 'You can change this with the school before SSS 1 begins.'
                  : 'Junior classes follow one general curriculum.'
              }
              error={errors.preferredStream?.message}
            >
              <Select {...register('preferredStream')}>
                {(senior
                  ? (['SCIENCE', 'COMMERCIAL', 'HUMANITIES'] as const)
                  : (['GENERAL'] as const)
                ).map((stream) => (
                  <option key={stream} value={stream}>
                    {STREAM_LABEL[stream]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </Fieldset>

        <div className="bg-line h-px" />

        <Fieldset legend="About the applicant">
          <div className="grid gap-5 sm:grid-cols-3">
            <Field
              id={id('firstName')}
              label="First name"
              required
              error={errors.firstName?.message}
            >
              <Input autoComplete="off" {...register('firstName')} />
            </Field>
            <Field id={id('middleName')} label="Middle name" error={errors.middleName?.message}>
              <Input autoComplete="off" {...register('middleName')} />
            </Field>
            <Field id={id('lastName')} label="Surname" required error={errors.lastName?.message}>
              <Input autoComplete="off" {...register('lastName')} />
            </Field>
          </div>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field id={id('gender')} label="Sex" required error={errors.gender?.message}>
              <Select {...register('gender')}>
                <option value="">Choose…</option>
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
              </Select>
            </Field>
            <Field
              id={id('dateOfBirth')}
              label="Date of birth"
              required
              error={errors.dateOfBirth?.message}
            >
              <Input type="date" {...register('dateOfBirth')} />
            </Field>
            <Field
              id={id('stateOfOrigin')}
              label="State of origin"
              error={errors.stateOfOrigin?.message}
            >
              <Select {...register('stateOfOrigin')}>
                <option value="">Choose…</option>
                {NIGERIAN_STATES.map((state) => (
                  <option key={state} value={state}>
                    {state}
                  </option>
                ))}
                <option value="Outside Nigeria">Outside Nigeria</option>
              </Select>
            </Field>
          </div>
          <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
            <Field
              id={id('previousSchool')}
              label="Current or last school"
              required
              error={errors.previousSchool?.message}
            >
              <Input autoComplete="off" {...register('previousSchool')} />
            </Field>
            <Field
              id={id('lastClassCompleted')}
              label="Class there"
              hint="For example Primary 5"
              error={errors.lastClassCompleted?.message}
            >
              <Input autoComplete="off" {...register('lastClassCompleted')} />
            </Field>
          </div>
        </Fieldset>

        <div className="bg-line h-px" />

        <Fieldset
          legend="Parent or guardian"
          description="We send the confirmation and every update to this email address."
        >
          <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
            <Field
              id={id('guardianName')}
              label="Full name"
              required
              error={errors.guardianName?.message}
            >
              <Input autoComplete="name" {...register('guardianName')} />
            </Field>
            <Field
              id={id('guardianRelationship')}
              label="Relationship"
              required
              error={errors.guardianRelationship?.message}
            >
              <Select {...register('guardianRelationship')}>
                <option value="">Choose…</option>
                <option>Mother</option>
                <option>Father</option>
                <option>Guardian</option>
                <option>Other relative</option>
              </Select>
            </Field>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              id={id('guardianEmail')}
              label="Email address"
              required
              error={errors.guardianEmail?.message}
            >
              <Input
                type="email"
                inputMode="email"
                autoComplete="email"
                {...register('guardianEmail')}
              />
            </Field>
            <Field
              id={id('guardianPhone')}
              label="Phone number"
              required
              hint="WhatsApp is fine"
              error={errors.guardianPhone?.message}
            >
              <Input type="tel" inputMode="tel" autoComplete="tel" {...register('guardianPhone')} />
            </Field>
          </div>
          <Field id={id('address')} label="Home address" required error={errors.address?.message}>
            <Textarea rows={3} autoComplete="street-address" {...register('address')} />
          </Field>
        </Fieldset>

        <div className="bg-line h-px" />

        <Fieldset legend="Anything else">
          <Field
            id={id('medicalNotes')}
            label="Medical or learning needs"
            hint="Allergies, conditions or support your child receives. This helps us plan, and never counts against an application."
            error={errors.medicalNotes?.message}
          >
            <Textarea rows={3} {...register('medicalNotes')} />
          </Field>
          <Field
            id={id('howHeard')}
            label="How did you hear about us?"
            error={errors.howHeard?.message}
          >
            <Select {...register('howHeard')}>
              <option value="">Choose…</option>
              <option>Friend or family</option>
              <option>Website</option>
              <option>Social media</option>
              <option>Church or mosque</option>
              <option>Signboard or flyer</option>
              <option>Other</option>
            </Select>
          </Field>
          <Controller
            control={control}
            name="consent"
            render={({ field }) => (
              <Checkbox
                id={id('consent')}
                checked={Boolean(field.value)}
                onCheckedChange={(value) => field.onChange(value)}
                error={errors.consent?.message}
                label={
                  <>
                    The details above are correct, and I agree that the school may use them to
                    process this application as described in the{' '}
                    <Link href="/privacy" className="text-accent-text underline underline-offset-2">
                      privacy notice
                    </Link>
                    .
                  </>
                }
              />
            )}
          />
        </Fieldset>
      </Card>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="lg" loading={isSubmitting}>
          {isSubmitting ? 'Submitting…' : 'Submit application'}
        </Button>
        <p className="text-subtle text-sm">You will get a reference number straight away.</p>
      </div>
    </form>
  );
};
