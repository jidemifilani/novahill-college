'use client';

import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input, Select, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import { JOB_STATUS_LABEL, JOB_TYPE_LABEL } from '@/lib/labels';
import type { JobPostingInput, JobPostingOutput } from '@/lib/validation/community';
import { JOB_STATUS_VALUES, JOB_TYPE_VALUES } from '@/lib/validation/values';

const id = (field: string) => `job-${field}`;

export const JobForm = ({ jobId, defaults }: { jobId?: string; defaults: JobPostingInput }) => {
  const router = useRouter();
  const form = useForm<JobPostingInput, unknown, JobPostingOutput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/community').then((module) => module.jobPostingSchema),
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
      if (jobId) {
        await api.patch(`/api/admin/careers/${jobId}`, values);
        toast.success('Vacancy saved');
        router.refresh();
      } else {
        const created = await api.post<{ id: string }>('/api/admin/careers', values);
        toast.success(values.status === 'OPEN' ? 'Vacancy published' : 'Draft saved');
        router.replace(`/admin/careers/${created.id}`);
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
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            id={id('title')}
            label="Job title"
            required
            error={formState.errors.title?.message}
          >
            <Input {...register('title')} />
          </Field>
          <Field
            id={id('department')}
            label="Department"
            required
            hint="e.g. Sciences, Administration"
            error={formState.errors.department?.message}
          >
            <Input {...register('department')} />
          </Field>
          <Field id={id('type')} label="Type" required error={formState.errors.type?.message}>
            <Select {...register('type')}>
              {JOB_TYPE_VALUES.map((value) => (
                <option key={value} value={value}>
                  {JOB_TYPE_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            id={id('closesOn')}
            label="Closing date"
            hint="Leave blank to keep it open until filled"
            error={formState.errors.closesOn?.message}
          >
            <Input type="date" {...register('closesOn')} />
          </Field>
        </div>
        <Field
          id={id('summary')}
          label="One-line summary"
          required
          hint="Shown on the careers page list"
          error={formState.errors.summary?.message}
        >
          <Input {...register('summary')} />
        </Field>
        <Field
          id={id('description')}
          label="The role"
          required
          hint="Separate paragraphs with a blank line"
          error={formState.errors.description?.message}
        >
          <Textarea rows={8} {...register('description')} />
        </Field>
        <Field
          id={id('requirements')}
          label="What you need"
          required
          hint="One requirement per line"
          error={formState.errors.requirements?.message}
        >
          <Textarea rows={5} {...register('requirements')} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            id={id('salaryNote')}
            label="Salary note"
            hint="Optional, e.g. Competitive, plus pension"
            error={formState.errors.salaryNote?.message}
          >
            <Input {...register('salaryNote')} />
          </Field>
          <Field
            id={id('status')}
            label="Status"
            hint="Open vacancies appear on the careers page"
            error={formState.errors.status?.message}
          >
            <Select {...register('status')}>
              {JOB_STATUS_VALUES.map((value) => (
                <option key={value} value={value}>
                  {JOB_STATUS_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Card>
      <div>
        <Button type="submit" loading={formState.isSubmitting}>
          {jobId ? 'Save vacancy' : 'Create vacancy'}
        </Button>
      </div>
    </form>
  );
};
