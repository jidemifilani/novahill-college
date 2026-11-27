'use client';

import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Checkbox, ErrorSummary, Field, Input, Switch, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import type { TestimonialInput, TestimonialOutput } from '@/lib/validation/website';

const id = (field: string) => `testimonial-${field}`;

export const TestimonialForm = ({
  testimonialId,
  defaults,
}: {
  testimonialId?: string;
  defaults: Omit<TestimonialInput, 'consentConfirmed'> & { consentConfirmed: boolean };
}) => {
  const router = useRouter();
  const form = useForm<TestimonialInput, unknown, TestimonialOutput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/website').then((module) => module.testimonialSchema),
    ),
    defaultValues: defaults as TestimonialInput,
    mode: 'onBlur',
  });
  const { register, control, formState } = form;
  const { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset } =
    useFormFeedback(form.setError);

  const onSubmit = form.handleSubmit(async (values) => {
    reset();
    try {
      if (testimonialId) {
        await api.patch(`/api/admin/testimonials/${testimonialId}`, values);
        toast.success('Testimonial saved');
        router.refresh();
      } else {
        await api.post('/api/admin/testimonials', values);
        toast.success('Testimonial added');
        router.replace('/admin/testimonials');
        router.refresh();
      }
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  return (
    <form noValidate onSubmit={onSubmit} className="flex max-w-3xl flex-col gap-4">
      <ErrorSummary ref={bindSummary} errors={summary} idFor={id} />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
          {formError}
        </InlineAlert>
      ) : null}
      <Card className="flex flex-col gap-5">
        <Field
          id={id('quote')}
          label="What they said"
          required
          hint="Their own words, lightly edited at most. 20 to 600 characters."
          error={formState.errors.quote?.message}
        >
          <Textarea rows={5} {...register('quote')} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            id={id('name')}
            label="Name as shown"
            required
            hint="First name and initial is enough, e.g. Mrs Funke A."
            error={formState.errors.name?.message}
          >
            <Input {...register('name')} />
          </Field>
          <Field
            id={id('role')}
            label="Who they are"
            required
            hint="e.g. Parent of an SSS 2 student"
            error={formState.errors.role?.message}
          >
            <Input {...register('role')} />
          </Field>
        </div>
        <Field
          id={id('sortOrder')}
          label="Order"
          hint="Lower numbers appear first."
          error={formState.errors.sortOrder?.message}
        >
          <Input
            type="number"
            min={0}
            max={1000}
            inputMode="numeric"
            className="sm:max-w-32"
            {...register('sortOrder', { valueAsNumber: true })}
          />
        </Field>
        <Controller
          control={control}
          name="consentConfirmed"
          render={({ field }) => (
            <Checkbox
              id={id('consentConfirmed')}
              checked={field.value === true}
              onCheckedChange={(value) => field.onChange(value)}
              error={formState.errors.consentConfirmed?.message}
              label="This person agreed, in writing or by message, to their words and name being published."
            />
          )}
        />
        <Controller
          control={control}
          name="isPublished"
          render={({ field }) => (
            <Switch
              id={id('isPublished')}
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
              label="Show on the website"
            />
          )}
        />
      </Card>
      <div>
        <Button type="submit" loading={formState.isSubmitting}>
          {testimonialId ? 'Save changes' : 'Add testimonial'}
        </Button>
      </div>
    </form>
  );
};
