'use client';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { SecretReveal } from '@/components/admin/api-action';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input, Select, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import type { StudentInput, StudentOutput } from '@/lib/validation/admin';
import { BLOOD_GROUP_VALUES, GENOTYPE_VALUES } from '@/lib/validation/values';

const id = (field: string) => `student-${field}`;

export const StudentForm = ({
  studentId,
  defaults,
  classes,
  canSave,
}: {
  studentId?: string;
  defaults: StudentInput;
  classes: { id: string; name: string }[];
  canSave: boolean;
}) => {
  const router = useRouter();
  const [created, setCreated] = useState<{
    id: string;
    admissionNumber: string;
    temporaryPassword: string;
  } | null>(null);
  const form = useForm<StudentInput, unknown, StudentOutput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/admin').then((module) => module.studentSchema),
    ),
    defaultValues: defaults,
    mode: 'onBlur',
  });
  const { register, formState } = form;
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
      if (studentId) {
        await api.patch(`/api/admin/students/${studentId}`, values);
        toast.success('Student record saved');
        router.refresh();
      } else {
        const result = await api.post<{
          id: string;
          admissionNumber: string;
          temporaryPassword: string;
        }>('/api/admin/students', values);
        toast.success(`Student added as ${result.admissionNumber}`);
        setCreated(result);
      }
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  if (created) {
    return (
      <Card className="flex flex-col gap-4">
        <InlineAlert
          tone="success"
          title={`Student added: ${created.admissionNumber}`}
          live={false}
        >
          Give the family the admission number and the temporary password below.
        </InlineAlert>
        <SecretReveal
          label="Temporary portal password"
          value={created.temporaryPassword}
          note="Shown once only. The student chooses a new password at first sign-in."
        />
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => router.push(`/admin/students/${created.id}`)}>
            Open the record
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setCreated(null);
              form.reset(defaults);
            }}
          >
            Add another student
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      <ErrorSummary ref={bindSummary} errors={feedbackSummary} idFor={id} />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
          {formError}
        </InlineAlert>
      ) : null}
      <fieldset disabled={!canSave} className="contents">
        <Card className="flex flex-col gap-5">
          <h2 className="text-fg text-lg font-semibold">Student</h2>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field
              id={id('firstName')}
              label="First name"
              required
              error={formState.errors.firstName?.message}
            >
              <Input {...register('firstName')} />
            </Field>
            <Field
              id={id('middleName')}
              label="Middle name"
              error={formState.errors.middleName?.message}
            >
              <Input {...register('middleName')} />
            </Field>
            <Field
              id={id('lastName')}
              label="Surname"
              required
              error={formState.errors.lastName?.message}
            >
              <Input {...register('lastName')} />
            </Field>
          </div>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field id={id('gender')} label="Sex" required error={formState.errors.gender?.message}>
              <Select {...register('gender')}>
                <option value="">Choose…</option>
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
              </Select>
            </Field>
            <Field
              id={id('dateOfBirth')}
              label="Date of birth"
              required
              error={formState.errors.dateOfBirth?.message}
            >
              <Input type="date" {...register('dateOfBirth')} />
            </Field>
            <Field id={id('house')} label="House" error={formState.errors.house?.message}>
              <Select {...register('house')}>
                <option value="">None yet</option>
                {['Amber', 'Jade', 'Cobalt', 'Coral'].map((house) => (
                  <option key={house}>{house}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id={id('classId')} label="Class" error={formState.errors.classId?.message}>
              <Select {...register('classId')}>
                <option value="">Not placed</option>
                {classes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              id={id('status')}
              label="Status"
              hint="Only active students can sign in to the portal."
              error={formState.errors.status?.message}
            >
              <Select {...register('status')}>
                <option value="ACTIVE">Active</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="GRADUATED">Graduated</option>
                <option value="WITHDRAWN">Withdrawn</option>
              </Select>
            </Field>
          </div>
        </Card>
        <Card className="flex flex-col gap-5">
          <h2 className="text-fg text-lg font-semibold">Parent or guardian</h2>
          <Field
            id={id('guardianName')}
            label="Name"
            required
            error={formState.errors.guardianName?.message}
          >
            <Input {...register('guardianName')} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              id={id('guardianPhone')}
              label="Phone"
              required
              error={formState.errors.guardianPhone?.message}
            >
              <Input type="tel" {...register('guardianPhone')} />
            </Field>
            <Field
              id={id('guardianEmail')}
              label="Email"
              error={formState.errors.guardianEmail?.message}
            >
              <Input type="email" {...register('guardianEmail')} />
            </Field>
          </div>
          <Field id={id('address')} label="Home address" error={formState.errors.address?.message}>
            <Textarea rows={2} {...register('address')} />
          </Field>
        </Card>
        <Card className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h2 className="text-fg text-lg font-semibold">Permanent record</h2>
            <p className="text-muted text-sm">
              Kept in the records archive for as long as the school exists, including after the
              student leaves. All optional.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field
              id={id('stateOfOrigin')}
              label="State of origin"
              error={formState.errors.stateOfOrigin?.message}
            >
              <Input {...register('stateOfOrigin')} />
            </Field>
            <Field id={id('lga')} label="LGA" error={formState.errors.lga?.message}>
              <Input {...register('lga')} />
            </Field>
            <Field id={id('religion')} label="Religion" error={formState.errors.religion?.message}>
              <Input {...register('religion')} />
            </Field>
          </div>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field
              id={id('bloodGroup')}
              label="Blood group"
              error={formState.errors.bloodGroup?.message}
            >
              <Select {...register('bloodGroup')}>
                <option value="">Not known</option>
                {BLOOD_GROUP_VALUES.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </Select>
            </Field>
            <Field id={id('genotype')} label="Genotype" error={formState.errors.genotype?.message}>
              <Select {...register('genotype')}>
                <option value="">Not known</option>
                {GENOTYPE_VALUES.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </Select>
            </Field>
            <Field
              id={id('previousSchool')}
              label="Previous school"
              error={formState.errors.previousSchool?.message}
            >
              <Input {...register('previousSchool')} />
            </Field>
          </div>
          <Field
            id={id('medicalNotes')}
            label="Medical notes"
            hint="Allergies, conditions, medication. Shown only to staff who can read student records."
            error={formState.errors.medicalNotes?.message}
          >
            <Textarea rows={2} {...register('medicalNotes')} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-[1fr_2fr]">
            <Field
              id={id('leftOn')}
              label="Date left"
              hint="Filled in automatically when the status becomes Graduated or Withdrawn"
              error={formState.errors.leftOn?.message}
            >
              <Input type="date" {...register('leftOn')} />
            </Field>
            <Field
              id={id('leavingNote')}
              label="Leaving note"
              hint="For example: transferred to another school, completed SSS 3"
              error={formState.errors.leavingNote?.message}
            >
              <Input {...register('leavingNote')} />
            </Field>
          </div>
        </Card>
      </fieldset>
      {canSave ? (
        <div>
          <Button type="submit" loading={formState.isSubmitting}>
            {studentId ? 'Save changes' : 'Add student'}
          </Button>
        </div>
      ) : null}
    </form>
  );
};
