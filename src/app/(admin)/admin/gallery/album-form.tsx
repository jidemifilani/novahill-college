'use client';

import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input, Switch, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import type { AlbumInput, AlbumOutput } from '@/lib/validation/website';

const id = (field: string) => `album-${field}`;

export const AlbumForm = ({ albumId, defaults }: { albumId?: string; defaults: AlbumInput }) => {
  const router = useRouter();
  const form = useForm<AlbumInput, unknown, AlbumOutput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/website').then((module) => module.albumSchema),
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
      if (albumId) {
        await api.patch(`/api/admin/gallery/${albumId}`, values);
        toast.success('Album saved');
        router.refresh();
      } else {
        const created = await api.post<{ id: string }>('/api/admin/gallery', values);
        toast.success('Album created. Now add the photos.');
        router.replace(`/admin/gallery/${created.id}`);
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
        <Field id={id('title')} label="Album title" required error={formState.errors.title?.message}>
          <Input {...register('title')} />
        </Field>
        <Field
          id={id('description')}
          label="Short description"
          hint="Optional. One or two sentences shown above the photos."
          error={formState.errors.description?.message}
        >
          <Textarea rows={3} {...register('description')} />
        </Field>
        <Field
          id={id('eventDate')}
          label="Date of the event"
          hint="Optional"
          error={formState.errors.eventDate?.message}
        >
          <Input type="date" className="sm:max-w-56" {...register('eventDate')} />
        </Field>
        <Controller
          control={control}
          name="isPublished"
          render={({ field }) => (
            <Switch
              id={id('isPublished')}
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
              label="Show on the website"
              description="Keep it hidden until every photo has a description."
            />
          )}
        />
      </Card>
      <div>
        <Button type="submit" loading={formState.isSubmitting}>
          {albumId ? 'Save album' : 'Create album'}
        </Button>
      </div>
    </form>
  );
};
