'use client';

import { ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert, SuccessMark } from '@/components/ui/feedback';
import { Checkbox, ErrorSummary, Field, Input, Select, Textarea } from '@/components/ui/form';
import { api } from '@/lib/client/api';
import { REPORTER_ROLE_LABEL } from '@/lib/labels';
import type { SafeguardingConcernInput } from '@/lib/validation/community';
import { REPORTER_ROLE_VALUES } from '@/lib/validation/values';

const id = (field: string) => `concern-${field}`;

type Values = Omit<SafeguardingConcernInput, 'anonymous' | 'urgent'> & {
  anonymous: boolean;
  urgent: boolean;
};

/**
 * The confidential report. No toast on success: someone may be reading over
 * the reporter's shoulder, so the confirmation stays in the page, plainly.
 */
export const ConcernForm = () => {
  const [reference, setReference] = useState<string | null>(null);
  const form = useForm<Values>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/community').then((module) => module.safeguardingConcernSchema),
    ) as never,
    defaultValues: {
      reporterRole: '' as never,
      anonymous: false,
      reporterName: '',
      reporterContact: '',
      aboutName: '',
      concern: '',
      urgent: false,
      website: '',
    },
    mode: 'onBlur',
  });
  const { register, control, formState, handleSubmit } = form;
  const anonymous = useWatch({ control, name: 'anonymous' });
  const { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset } =
    useFormFeedback(form.setError);

  const onSubmit = handleSubmit(async (values) => {
    reset();
    try {
      const result = await api.post<{ reference: string }>('/api/public/safeguarding', values);
      setReference(result.reference);
      form.reset();
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  if (reference) {
    return (
      <div className="rise-in flex flex-col items-center gap-3 py-4 text-center" role="status">
        <SuccessMark />
        <p className="text-fg text-lg font-semibold">
          Your concern has reached the safeguarding lead
        </p>
        <p className="text-muted">
          Reference <span className="text-fg font-mono">{reference}</span>. Quote it if you contact
          the school about this. Thank you for speaking up.
        </p>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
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
      <Field
        id={id('reporterRole')}
        label="I am"
        required
        error={formState.errors.reporterRole?.message}
      >
        <Select {...register('reporterRole')}>
          <option value="">Choose…</option>
          {REPORTER_ROLE_VALUES.map((value) => (
            <option key={value} value={value}>
              {REPORTER_ROLE_LABEL[value]}
            </option>
          ))}
        </Select>
      </Field>
      <Controller
        control={control}
        name="anonymous"
        render={({ field }) => (
          <Checkbox
            id={id('anonymous')}
            checked={Boolean(field.value)}
            onCheckedChange={(value) => field.onChange(value)}
            label="Report anonymously (the lead will not be able to reply to you)"
          />
        )}
      />
      {anonymous ? null : (
        <>
          <Field
            id={id('reporterName')}
            label="Your name"
            hint="Optional"
            error={formState.errors.reporterName?.message}
          >
            <Input autoComplete="name" {...register('reporterName')} />
          </Field>
          <Field
            id={id('reporterContact')}
            label="Phone or email"
            required
            hint="So the lead can reply"
            error={formState.errors.reporterContact?.message}
          >
            <Input autoComplete="email" {...register('reporterContact')} />
          </Field>
        </>
      )}
      <Field
        id={id('aboutName')}
        label="Which student (or adult) is it about?"
        hint="Optional: a name and class, if you know them"
        error={formState.errors.aboutName?.message}
      >
        <Input autoComplete="off" {...register('aboutName')} />
      </Field>
      <Field
        id={id('concern')}
        label="What happened, or what worries you?"
        required
        hint="Write what you saw or heard, when and where. You do not need proof."
        error={formState.errors.concern?.message}
      >
        <Textarea rows={6} {...register('concern')} />
      </Field>
      <Controller
        control={control}
        name="urgent"
        render={({ field }) => (
          <Checkbox
            id={id('urgent')}
            checked={Boolean(field.value)}
            onCheckedChange={(value) => field.onChange(value)}
            label="This is urgent: a student may be at risk today"
          />
        )}
      />
      <div>
        <Button type="submit" loading={formState.isSubmitting}>
          <ShieldAlert aria-hidden size={16} strokeWidth={1.75} /> Send in confidence
        </Button>
      </div>
    </form>
  );
};
