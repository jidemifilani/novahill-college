'use client';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { GraduationCap } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { SecretReveal } from '@/components/admin/api-action';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import { APPLICATION_STATUS_LABEL, APPLICATION_TRANSITIONS } from '@/lib/labels';
import type { ApplicationStatus } from '@/generated/prisma/enums';
import type { ApplicationUpdateInput } from '@/lib/validation/admin';

export const StatusUpdateForm = ({
  applicationId,
  current,
  examDate,
}: {
  applicationId: string;
  current: ApplicationStatus;
  examDate: string;
}) => {
  const router = useRouter();
  const allowed = APPLICATION_TRANSITIONS[current];
  const form = useForm<ApplicationUpdateInput>({
    resolver: lazyResolver(() =>
      import('@/lib/validation/admin').then((module) => module.applicationUpdateSchema),
    ),
    defaultValues: { status: allowed[0] ?? current, note: '', examDate },
  });
  const {
    formError,
    bindAlert,
    onServerError,
    reset: resetFeedback,
  } = useFormFeedback(form.setError);
  const next = useWatch({ control: form.control, name: 'status' });

  if (allowed.length === 0) {
    return (
      <InlineAlert tone="success" title="This application is complete" live={false}>
        The applicant has been admitted. Manage them from the student record.
      </InlineAlert>
    );
  }

  const onSubmit = form.handleSubmit(async (values) => {
    resetFeedback();
    try {
      await api.patch(`/api/admin/applications/${applicationId}`, values);
      toast.success(`Moved to “${APPLICATION_STATUS_LABEL[values.status as ApplicationStatus]}”`, {
        description: 'The parent has been emailed about the change.',
      });
      form.reset({ status: values.status, note: '', examDate: values.examDate ?? '' });
      router.refresh();
    } catch (error) {
      onServerError(error);
    }
  });

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Status not changed">
          {formError}
        </InlineAlert>
      ) : null}
      <Field id="app-status" label="Move to" error={form.formState.errors.status?.message}>
        <Select {...form.register('status')}>
          {allowed.map((status) => (
            <option key={status} value={status}>
              {APPLICATION_STATUS_LABEL[status]}
            </option>
          ))}
        </Select>
      </Field>
      {next === 'EXAM_SCHEDULED' ? (
        <Field
          id="app-examDate"
          label="Assessment date and time"
          hint="Lagos time"
          error={form.formState.errors.examDate?.message}
        >
          <Input type="datetime-local" {...form.register('examDate')} />
        </Field>
      ) : null}
      <Field
        id="app-note"
        label="Note for the file"
        hint="Staff only. Parents never see notes."
        error={form.formState.errors.note?.message}
      >
        <Textarea rows={3} {...form.register('note')} />
      </Field>
      <div>
        <Button type="submit" loading={form.formState.isSubmitting}>
          Update status
        </Button>
      </div>
    </form>
  );
};

export const EnrollPanel = ({
  applicationId,
  classes,
}: {
  applicationId: string;
  classes: { id: string; name: string; full: boolean }[];
}) => {
  const router = useRouter();
  const [classId, setClassId] = useState(classes.find((item) => !item.full)?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{
    admissionNumber: string;
    temporaryPassword: string;
  } | null>(null);

  if (created) {
    return (
      <div className="flex flex-col gap-3">
        <InlineAlert tone="success" title={`Enrolled as ${created.admissionNumber}`} live={false}>
          The student record is ready and the application is marked Admitted.
        </InlineAlert>
        <SecretReveal
          label="Temporary portal password"
          value={created.temporaryPassword}
          note="Shown once only. Give it to the family with the admission number; the student chooses a new password at first sign-in."
        />
      </div>
    );
  }

  if (classes.length === 0) {
    return (
      <InlineAlert tone="warning" title="No class to enrol into" live={false}>
        Create a class for this level under Classes &amp; subjects first.
      </InlineAlert>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <InlineAlert tone="danger" title="Not enrolled">
          {error}
        </InlineAlert>
      ) : null}
      <Field id="enroll-class" label="Class">
        <Select value={classId} onChange={(event) => setClassId(event.target.value)}>
          {classes.map((item) => (
            <option key={item.id} value={item.id} disabled={item.full}>
              {item.name}
              {item.full ? ' (full)' : ''}
            </option>
          ))}
        </Select>
      </Field>
      <div>
        <Button
          loading={busy}
          disabled={!classId}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              const result = await api.post<{ admissionNumber: string; temporaryPassword: string }>(
                `/api/admin/applications/${applicationId}/enroll`,
                { classId },
              );
              setCreated(result);
              toast.success('Student enrolled');
              router.refresh();
            } catch (caught) {
              setError(
                caught instanceof Error ? caught.message : 'Enrolment failed. Please try again.',
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <GraduationCap aria-hidden size={16} strokeWidth={1.75} /> Enrol as a student
        </Button>
      </div>
    </div>
  );
};
