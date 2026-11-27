'use client';

import { Check, CornerUpLeft, Save, Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { ErrorSummary, Field, Input, Select, Textarea } from '@/components/ui/form';
import { InlineAlert } from '@/components/ui/feedback';
import { toast } from '@/components/ui/toast';
import { api, toErrorMessage } from '@/lib/client/api';
import type { LessonNoteInput, LessonNoteOutput } from '@/lib/validation/teaching';

const LEVELS = [
  ['JSS1', 'JSS 1'],
  ['JSS2', 'JSS 2'],
  ['JSS3', 'JSS 3'],
  ['SSS1', 'SSS 1'],
  ['SSS2', 'SSS 2'],
  ['SSS3', 'SSS 3'],
] as const;

const id = (field: string) => `note-${field}`;

/** Write or revise a lesson note; save as a draft or send it for review. */
export const LessonNoteForm = ({
  noteId,
  defaults,
  subjects,
}: {
  noteId?: string;
  defaults: LessonNoteInput;
  subjects: { id: string; name: string }[];
}) => {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const form = useForm<LessonNoteInput, unknown, LessonNoteOutput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/teaching').then((module) => module.lessonNoteSchema),
    ),
    defaultValues: defaults,
  });
  const { register, formState } = form;
  const errors = formState.errors;
  const { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset } =
    useFormFeedback(form.setError);

  const persist = async (values: LessonNoteOutput) => {
    if (noteId) {
      await api.patch(`/api/admin/lesson-notes/${noteId}`, values);
      return noteId;
    }
    const created = await api.post<{ id: string }>('/api/admin/lesson-notes', values);
    return created.id;
  };

  const saveDraft = form.handleSubmit(async (values) => {
    reset();
    try {
      const savedId = await persist(values);
      toast.success('Draft saved');
      if (!noteId) router.replace(`/admin/lesson-notes/${savedId}`);
      router.refresh();
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  const submitForReview = form.handleSubmit(async (values) => {
    reset();
    setSubmitting(true);
    try {
      const savedId = await persist(values);
      await api.post(`/api/admin/lesson-notes/${savedId}/submit`);
      toast.success('Sent for review', { description: 'Your head of department has been told.' });
      router.replace('/admin/lesson-notes');
      router.refresh();
    } catch (error) {
      onServerError(error);
    } finally {
      setSubmitting(false);
    }
  }, onInvalid);

  return (
    <form noValidate onSubmit={saveDraft} className="flex flex-col gap-5">
      <ErrorSummary ref={bindSummary} errors={summary} idFor={id} />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
          {formError}
        </InlineAlert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id={id('subjectId')} label="Subject" error={errors.subjectId?.message}>
          <Select {...register('subjectId')}>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field id={id('classLevel')} label="Class" error={errors.classLevel?.message}>
          <Select {...register('classLevel')}>
            {LEVELS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field id={id('weekStarting')} label="Week starting" error={errors.weekStarting?.message}>
          <Input type="date" {...register('weekStarting')} />
        </Field>
      </div>
      <Field id={id('topic')} label="Topic" error={errors.topic?.message}>
        <Input {...register('topic')} />
      </Field>
      <Field
        id={id('objectives')}
        label="Objectives"
        hint="By the end of the lesson, students should be able to…"
        error={errors.objectives?.message}
      >
        <Textarea rows={4} {...register('objectives')} />
      </Field>
      <Field
        id={id('content')}
        label="Lesson content"
        hint="Introduction, presentation steps, evaluation and the assignment."
        error={errors.content?.message}
      >
        <Textarea rows={14} {...register('content')} />
      </Field>
      <Field
        id={id('resources')}
        label="Teaching aids"
        hint="Optional"
        error={errors.resources?.message}
      >
        <Input {...register('resources')} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="secondary" loading={formState.isSubmitting && !submitting}>
          <Save aria-hidden size={16} strokeWidth={1.75} /> Save draft
        </Button>
        <Button type="button" loading={submitting} onClick={() => void submitForReview()}>
          <Send aria-hidden size={16} strokeWidth={1.75} /> Submit for review
        </Button>
      </div>
    </form>
  );
};

/** Approve, or return with a comment saying what to change. */
export const ReviewForm = ({ noteId }: { noteId: string }) => {
  const router = useRouter();
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState<'APPROVED' | 'RETURNED' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const decide = async (decision: 'APPROVED' | 'RETURNED') => {
    setBusy(decision);
    setError(null);
    try {
      await api.post(`/api/admin/lesson-notes/${noteId}/review`, { decision, comment });
      toast.success(decision === 'APPROVED' ? 'Lesson note approved' : 'Returned to the teacher');
      router.replace('/admin/lesson-notes?tab=review');
      router.refresh();
    } catch (failure) {
      setError(toErrorMessage(failure));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {error ? (
        <InlineAlert tone="danger" title="Not saved">
          {error}
        </InlineAlert>
      ) : null}
      <Field id="review-comment" label="Comment" hint="Required when returning a note.">
        <Textarea rows={3} value={comment} onChange={(event) => setComment(event.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button
          loading={busy === 'APPROVED'}
          disabled={busy !== null}
          onClick={() => void decide('APPROVED')}
        >
          <Check aria-hidden size={16} strokeWidth={1.75} /> Approve
        </Button>
        <Button
          variant="secondary"
          loading={busy === 'RETURNED'}
          disabled={busy !== null}
          onClick={() => void decide('RETURNED')}
        >
          <CornerUpLeft aria-hidden size={16} strokeWidth={1.75} /> Return with comment
        </Button>
      </div>
    </div>
  );
};
