'use client';

import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { InlineAlert } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import type { HomeworkInput, HomeworkOutput } from '@/lib/validation/teaching';

type Target = { classId: string; className: string; subjectId: string; subjectName: string };

/** Sets homework for one of the teacher's own class and subject pairs. */
export const HomeworkDialog = ({
  targets,
  defaultDue,
}: {
  targets: Target[];
  defaultDue: string;
}) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const first = targets[0];
  const defaults: HomeworkInput = {
    classId: first?.classId ?? '',
    subjectId: first?.subjectId ?? '',
    title: '',
    instructions: '',
    dueAt: defaultDue,
  };
  const form = useForm<HomeworkInput, unknown, HomeworkOutput>({
    resolver: lazyResolver(() =>
      import('@/lib/validation/teaching').then((module) => module.homeworkSchema),
    ),
    defaultValues: defaults,
  });
  const {
    formError,
    bindAlert,
    onServerError,
    reset: resetFeedback,
  } = useFormFeedback(form.setError);
  const { register, formState, setValue } = form;

  const onSubmit = form.handleSubmit(async (values) => {
    resetFeedback();
    try {
      await api.post('/api/admin/homework', values);
      toast.success('Homework set', { description: 'Students and parents can see it now.' });
      setOpen(false);
      form.reset(defaults);
      router.refresh();
    } catch (error) {
      onServerError(error);
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="Set homework"
      description="It appears on the class's student portal and in the parent portal."
      trigger={
        <Button size="sm" disabled={targets.length === 0}>
          <Plus aria-hidden size={16} strokeWidth={1.75} /> Set homework
        </Button>
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {formError ? (
          <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
            {formError}
          </InlineAlert>
        ) : null}
        <Field id="homework-target" label="Class and subject">
          <Select
            defaultValue={first ? `${first.classId}|${first.subjectId}` : ''}
            onChange={(event) => {
              const [classId = '', subjectId = ''] = event.target.value.split('|');
              setValue('classId', classId);
              setValue('subjectId', subjectId);
            }}
          >
            {targets.map((target) => (
              <option
                key={`${target.classId}|${target.subjectId}`}
                value={`${target.classId}|${target.subjectId}`}
              >
                {target.className}: {target.subjectName}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="homework-title" label="Title" required error={formState.errors.title?.message}>
          <Input {...register('title')} />
        </Field>
        <Field
          id="homework-instructions"
          label="What to do"
          required
          error={formState.errors.instructions?.message}
        >
          <Textarea rows={5} {...register('instructions')} />
        </Field>
        <Field id="homework-due" label="Due" required error={formState.errors.dueAt?.message}>
          <Input type="datetime-local" {...register('dueAt')} />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" loading={formState.isSubmitting}>
            Set homework
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
