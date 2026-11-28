'use client';

import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input, Select, Switch, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import { CLASS_LEVEL_LABEL, CLASS_LEVELS } from '@/lib/labels';
import type { ClubInput, ClubOutput } from '@/lib/validation/operations';
import { WEEKDAY_VALUES } from '@/lib/validation/values';

const id = (field: string) => `club-${field}`;

export const ClubForm = ({ clubId, defaults }: { clubId?: string; defaults: ClubInput }) => {
  const router = useRouter();
  const form = useForm<ClubInput, unknown, ClubOutput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/operations').then((module) => module.clubSchema),
    ),
    defaultValues: defaults,
    mode: 'onBlur',
  });
  const { register, control, formState } = form;
  const { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset } =
    useFormFeedback(form.setError);

  const onSubmit = form.handleSubmit(async (values) => {
    reset();
    try {
      if (clubId) {
        await api.patch(`/api/admin/clubs/${clubId}`, values);
        toast.success('Club saved');
        router.refresh();
      } else {
        const created = await api.post<{ id: string }>('/api/admin/clubs', values);
        toast.success('Club added');
        router.replace(`/admin/clubs/${created.id}`);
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
        <Field id={id('name')} label="Club name" required error={formState.errors.name?.message}>
          <Input {...register('name')} />
        </Field>
        <Field
          id={id('description')}
          label="What members do"
          required
          hint="Shown to students in the portal"
          error={formState.errors.description?.message}
        >
          <Textarea rows={3} {...register('description')} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field
            id={id('meetingDay')}
            label="Meets on"
            required
            error={formState.errors.meetingDay?.message}
          >
            <Select {...register('meetingDay')}>
              {WEEKDAY_VALUES.map((day) => (
                <option key={day} value={day}>
                  {day}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            id={id('meetingTime')}
            label="Time"
            required
            hint="e.g. 2:30 to 3:30 pm"
            error={formState.errors.meetingTime?.message}
          >
            <Input {...register('meetingTime')} />
          </Field>
          <Field
            id={id('venue')}
            label="Where"
            hint="Optional"
            error={formState.errors.venue?.message}
          >
            <Input {...register('venue')} />
          </Field>
          <Field
            id={id('patronName')}
            label="Patron"
            hint="Optional, e.g. Mrs Okafor"
            error={formState.errors.patronName?.message}
          >
            <Input {...register('patronName')} />
          </Field>
          <Field
            id={id('capacity')}
            label="Places"
            hint="Leave blank for no limit"
            error={formState.errors.capacity?.message}
          >
            <Input
              inputMode="numeric"
              {...register('capacity', {
                setValueAs: (value: unknown) =>
                  value === '' || value === null || value === undefined ? null : Number(value),
              })}
            />
          </Field>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-fg mb-2 text-sm font-medium">
            Open to (leave all unticked for every class)
          </legend>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {CLASS_LEVELS.map((level) => (
              <label
                key={level}
                className="text-fg flex min-h-11 cursor-pointer items-center gap-2 text-sm"
              >
                <input
                  type="checkbox"
                  value={level}
                  className="accent-accent size-5"
                  {...register('levels')}
                />
                {CLASS_LEVEL_LABEL[level]}
              </label>
            ))}
          </div>
        </fieldset>
        <Controller
          control={control}
          name="isOpen"
          render={({ field }) => (
            <Switch
              id={id('isOpen')}
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
              label="Sign-up open"
              description="Students can join from the portal while this is on."
            />
          )}
        />
        <Controller
          control={control}
          name="isActive"
          render={({ field }) => (
            <Switch
              id={id('isActive')}
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
              label="Running this term"
              description="A club that is not running is hidden from students."
            />
          )}
        />
      </Card>
      <div>
        <Button type="submit" loading={formState.isSubmitting}>
          {clubId ? 'Save club' : 'Add club'}
        </Button>
      </div>
    </form>
  );
};
