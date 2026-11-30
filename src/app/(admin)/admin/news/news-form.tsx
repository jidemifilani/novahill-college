'use client';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { ImagePickerField } from '@/components/admin/content/image-picker';
import type { LibraryImage } from '@/components/admin/content/media-uploader';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input, Select, Switch, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import { NEWS_CATEGORY_LABEL } from '@/lib/labels';
import { NEWS_CATEGORY_VALUES } from '@/lib/validation/values';
import type { NewsInput, NewsOutput } from '@/lib/validation/admin';

const id = (field: string) => `news-${field}`;

export const NewsForm = ({
  postId,
  defaults,
  canPublish,
  library,
  canUpload,
}: {
  postId?: string;
  defaults: NewsInput;
  canPublish: boolean;
  /** Pictures for the cover photo: the media library and the built-in photos. */
  library: LibraryImage[];
  canUpload: boolean;
}) => {
  const router = useRouter();
  const [images, setImages] = useState(library);
  const form = useForm<NewsInput, unknown, NewsOutput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/admin').then((module) => module.newsSchema),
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
  const body = useWatch({ control: form.control, name: 'body' }) ?? '';

  const onSubmit = form.handleSubmit(async (values) => {
    resetFeedback();
    try {
      if (postId) {
        await api.patch(`/api/admin/news/${postId}`, values);
        toast.success(values.publish ? 'Story saved and live on the website' : 'Draft saved');
        router.refresh();
      } else {
        const created = await api.post<{ id: string }>('/api/admin/news', values);
        toast.success(values.publish ? 'Story published' : 'Draft created');
        router.replace(`/admin/news/${created.id}`);
      }
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  return (
    <form noValidate onSubmit={onSubmit} className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
      <div className="flex flex-col gap-4">
        <ErrorSummary ref={bindSummary} errors={feedbackSummary} idFor={id} />
        {formError ? (
          <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
            {formError}
          </InlineAlert>
        ) : null}
        <Card className="flex flex-col gap-5">
          <Field id={id('title')} label="Headline" required error={formState.errors.title?.message}>
            <Input {...register('title')} />
          </Field>
          <Field
            id={id('excerpt')}
            label="Summary"
            required
            hint="One or two sentences shown on cards and in search results."
            error={formState.errors.excerpt?.message}
          >
            <Textarea rows={2} {...register('excerpt')} />
          </Field>
          <Field
            id={id('body')}
            label="Story"
            required
            hint={`Leave a blank line between paragraphs. ${body.length} characters.`}
            error={formState.errors.body?.message}
          >
            <Textarea rows={16} {...register('body')} />
          </Field>
        </Card>
      </div>
      <div className="flex flex-col gap-4">
        <Card className="flex flex-col gap-5">
          <Controller
            control={control}
            name="coverImage"
            render={({ field }) => (
              <ImagePickerField
                id={id('coverImage')}
                label="Cover photo"
                optional
                hint="Leave empty and a photo is chosen to match the headline."
                value={field.value ?? ''}
                onChange={field.onChange}
                error={formState.errors.coverImage?.message}
                library={images}
                onLibraryChange={setImages}
                canUpload={canUpload}
              />
            )}
          />
        </Card>
        <Card className="flex flex-col gap-5">
          <Field id={id('category')} label="Category" error={formState.errors.category?.message}>
            <Select {...register('category')}>
              {NEWS_CATEGORY_VALUES.map((value) => (
                <option key={value} value={value}>
                  {NEWS_CATEGORY_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
          <Controller
            control={control}
            name="featured"
            render={({ field }) => (
              <Switch
                id={id('featured')}
                checked={Boolean(field.value)}
                onCheckedChange={field.onChange}
                label="Feature on the home page"
                description="Featured stories are shown first."
              />
            )}
          />
          <Controller
            control={control}
            name="publish"
            render={({ field }) => (
              <Switch
                id={id('publish')}
                checked={Boolean(field.value)}
                onCheckedChange={(value) => canPublish && field.onChange(value)}
                label="Published"
                description={
                  canPublish
                    ? 'Visible on the public website.'
                    : 'Your role can save drafts. A communications officer publishes them.'
                }
              />
            )}
          />
        </Card>
        <div>
          <Button type="submit" loading={formState.isSubmitting}>
            {postId ? 'Save changes' : 'Create story'}
          </Button>
        </div>
      </div>
    </form>
  );
};
