'use client';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';

import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input, Switch, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import type { SettingsInput, SettingsOutput } from '@/lib/validation/admin';

const id = (field: string) => `settings-${field}`;

export const SettingsForm = ({
  defaults,
  canEdit,
}: {
  defaults: SettingsInput;
  canEdit: boolean;
}) => {
  const router = useRouter();
  const form = useForm<SettingsInput, unknown, SettingsOutput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/admin').then((module) => module.settingsSchema),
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
  const number = { valueAsNumber: true } as const;

  const onSubmit = form.handleSubmit(async (values) => {
    resetFeedback();
    try {
      await api.put('/api/admin/settings', values);
      toast.success('Settings saved', {
        description: 'The website shows the new details straight away.',
      });
      router.refresh();
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      <ErrorSummary ref={bindSummary} errors={feedbackSummary} idFor={id} />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
          {formError}
        </InlineAlert>
      ) : null}
      <fieldset disabled={!canEdit} className="contents">
        <div className="grid gap-4 xl:grid-cols-2">
          <Card className="flex flex-col gap-5">
            <h2 className="text-fg text-lg font-semibold">Identity</h2>
            <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
              <Field
                id={id('schoolName')}
                label="School name"
                error={formState.errors.schoolName?.message}
              >
                <Input {...register('schoolName')} />
              </Field>
              <Field
                id={id('shortName')}
                label="Short name"
                error={formState.errors.shortName?.message}
              >
                <Input {...register('shortName')} />
              </Field>
            </div>
            <Field id={id('motto')} label="Motto" error={formState.errors.motto?.message}>
              <Input {...register('motto')} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
              <Field
                id={id('principalName')}
                label="Principal"
                error={formState.errors.principalName?.message}
              >
                <Input {...register('principalName')} />
              </Field>
              <Field
                id={id('foundedYear')}
                label="Founded"
                error={formState.errors.foundedYear?.message}
              >
                <Input type="number" {...register('foundedYear', number)} />
              </Field>
            </div>
          </Card>
          <Card className="flex flex-col gap-5">
            <h2 className="text-fg text-lg font-semibold">Contact</h2>
            <Field id={id('address')} label="Address" error={formState.errors.address?.message}>
              <Textarea rows={2} {...register('address')} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id={id('phone')} label="Phone" error={formState.errors.phone?.message}>
                <Input type="tel" {...register('phone')} />
              </Field>
              <Field id={id('email')} label="Email" error={formState.errors.email?.message}>
                <Input type="email" {...register('email')} />
              </Field>
            </div>
          </Card>
          <Card className="flex flex-col gap-5">
            <h2 className="text-fg text-lg font-semibold">Admissions</h2>
            <Controller
              control={control}
              name="admissionsOpen"
              render={({ field }) => (
                <Switch
                  id={id('admissionsOpen')}
                  checked={Boolean(field.value)}
                  onCheckedChange={field.onChange}
                  label="Accept online applications"
                  description="When off, the apply form is replaced by a waiting-list message."
                />
              )}
            />
            <Field
              id={id('admissionsSession')}
              label="Admitting for session"
              hint="For example 2027/2028"
              error={formState.errors.admissionsSession?.message}
            >
              <Input {...register('admissionsSession')} />
            </Field>
          </Card>
          <Card className="flex flex-col gap-5">
            <h2 className="text-fg text-lg font-semibold">Headline figures</h2>
            <p className="text-muted -mt-3 text-sm">
              Shown on the home page. Keep them true and up to date.
            </p>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                id={id('studentCount')}
                label="Students"
                error={formState.errors.studentCount?.message}
              >
                <Input type="number" {...register('studentCount', number)} />
              </Field>
              <Field
                id={id('teacherCount')}
                label="Teachers"
                error={formState.errors.teacherCount?.message}
              >
                <Input type="number" {...register('teacherCount', number)} />
              </Field>
              <Field
                id={id('waecCreditRate')}
                label="WAEC credit rate (%)"
                error={formState.errors.waecCreditRate?.message}
              >
                <Input type="number" {...register('waecCreditRate', number)} />
              </Field>
              <Field
                id={id('clubCount')}
                label="Clubs and societies"
                error={formState.errors.clubCount?.message}
              >
                <Input type="number" {...register('clubCount', number)} />
              </Field>
            </div>
          </Card>
        </div>
      </fieldset>
      {canEdit ? (
        <div>
          <Button type="submit" loading={formState.isSubmitting}>
            Save settings
          </Button>
        </div>
      ) : null}
    </form>
  );
};
