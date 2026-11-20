'use client';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';

import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input, Select, Switch, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import { EVENT_CATEGORY_LABEL } from '@/lib/labels';
import { EVENT_CATEGORY_VALUES } from '@/lib/validation/values';
import type { EventInput, EventOutput } from '@/lib/validation/admin';

const id = (field: string) => `event-${field}`;

export const EventForm = ({ eventId, defaults }: { eventId?: string; defaults: EventInput }) => {
  const router = useRouter();
  const form = useForm<EventInput, unknown, EventOutput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/admin').then((module) => module.eventSchema),
    ),
    defaultValues: defaults,
    mode: 'onBlur',
  });
  const { register, control, formState } = form;
  const {
    summary: feedbackSummary,
    formError,
    bindSummary,
    bindAlert,
    onInvalid,
    onServerError,
    reset: resetFeedback,
  } = useFormFeedback(form.setError);

  const onSubmit = form.handleSubmit(async (values) => {
    resetFeedback();
    try {
      if (eventId) {
        await api.patch(`/api/admin/events/${eventId}`, values);
        toast.success('Event saved');
        router.refresh();
      } else {
        await api.post('/api/admin/events', values);
        toast.success('Event added to the calendar');
        router.replace('/admin/events');
        router.refresh();
      }
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  return (
    <form noValidate onSubmit={onSubmit} className="flex max-w-3xl flex-col gap-4">
      <ErrorSummary ref={bindSummary} errors={feedbackSummary} idFor={id} />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
          {formError}
        </InlineAlert>
      ) : null}
      <Card className="flex flex-col gap-5">
        <Field id={id('title')} label="Title" required error={formState.errors.title?.message}>
          <Input {...register('title')} />
        </Field>
        <Field
          id={id('summary')}
          label="Summary"
          required
          error={formState.errors.summary?.message}
        >
          <Textarea rows={3} {...register('summary')} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            id={id('location')}
            label="Where"
            required
            error={formState.errors.location?.message}
          >
            <Input {...register('location')} />
          </Field>
          <Field id={id('category')} label="Category" error={formState.errors.category?.message}>
            <Select {...register('category')}>
              {EVENT_CATEGORY_VALUES.map((value) => (
                <option key={value} value={value}>
                  {EVENT_CATEGORY_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            id={id('startsAt')}
            label="Starts"
            required
            hint="Lagos time"
            error={formState.errors.startsAt?.message}
          >
            <Input type="datetime-local" {...register('startsAt')} />
          </Field>
          <Field
            id={id('endsAt')}
            label="Ends"
            hint="Optional"
            error={formState.errors.endsAt?.message}
          >
            <Input type="datetime-local" {...register('endsAt')} />
          </Field>
        </div>
        <Controller
          control={control}
          name="allDay"
          render={({ field }) => (
            <Switch
              id={id('allDay')}
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
              label="All-day event"
              description="Hides the times on the website."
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
              label="Show on the public calendar"
            />
          )}
        />
      </Card>
      <div>
        <Button type="submit" loading={formState.isSubmitting}>
          {eventId ? 'Save changes' : 'Add event'}
        </Button>
      </div>
    </form>
  );
};
