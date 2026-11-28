'use client';

import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import type { IssueInput } from '@/lib/validation/newsletter';

const id = (field: string) => `issue-${field}`;

export const IssueForm = ({
  issueId,
  defaults,
  posts,
}: {
  issueId?: string;
  defaults: IssueInput;
  posts: { id: string; title: string; date: string }[];
}) => {
  const router = useRouter();
  const form = useForm<IssueInput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/newsletter').then((module) => module.issueSchema),
    ),
    defaultValues: defaults,
    mode: 'onBlur',
  });
  const { register, formState } = form;
  const { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset } =
    useFormFeedback(form.setError);

  const onSubmit = form.handleSubmit(async (values) => {
    reset();
    try {
      if (issueId) {
        await api.patch(`/api/admin/newsletter/${issueId}`, values);
        toast.success('Draft saved');
        router.refresh();
      } else {
        const created = await api.post<{ id: string }>('/api/admin/newsletter', values);
        toast.success('Draft saved');
        router.replace(`/admin/newsletter/${created.id}`);
      }
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      <ErrorSummary ref={bindSummary} errors={summary} idFor={id} />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
          {formError}
        </InlineAlert>
      ) : null}
      <Card className="flex flex-col gap-5">
        <Field
          id={id('subject')}
          label="Subject line"
          required
          error={formState.errors.subject?.message}
        >
          <Input {...register('subject')} />
        </Field>
        <Field
          id={id('intro')}
          label="Introduction"
          required
          hint="A short letter from the school. Separate paragraphs with a blank line."
          error={formState.errors.intro?.message}
        >
          <Textarea rows={7} {...register('intro')} />
        </Field>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-fg mb-2 text-sm font-medium">News to include (up to 12)</legend>
          {posts.length === 0 ? (
            <p className="text-muted text-sm">
              No published news yet. Publish posts under News first.
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {posts.map((post) => (
                <li key={post.id}>
                  <label className="text-fg flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      value={post.id}
                      className="accent-accent size-5"
                      {...register('postIds')}
                    />
                    <span>
                      {post.title} <span className="text-muted">· {post.date}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {formState.errors.postIds?.message ? (
            <p className="text-danger text-sm font-medium">{formState.errors.postIds.message}</p>
          ) : null}
        </fieldset>
      </Card>
      <div>
        <Button type="submit" loading={formState.isSubmitting}>
          Save draft
        </Button>
      </div>
    </form>
  );
};
