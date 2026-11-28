'use client';

import { UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { ApiError, api } from '@/lib/client/api';
import type { PickupContactInput } from '@/lib/validation/operations';

const id = (field: string) => `pickup-${field}`;

/**
 * Adds a pickup adult. Used by parents (their own child) and by staff with
 * pickup.manage; only the endpoint differs.
 */
export const PickupForm = ({
  studentId,
  endpoint = `/api/parent/pickup/${studentId}`,
}: {
  studentId: string;
  endpoint?: string;
}) => {
  const router = useRouter();
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | undefined>();
  const [inputKey, setInputKey] = useState(0);
  const form = useForm<PickupContactInput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/operations').then((module) => module.pickupContactSchema),
    ),
    defaultValues: { fullName: '', relationship: '', phone: '', idNote: '', validUntil: '' },
    mode: 'onBlur',
  });
  const { register, formState, handleSubmit } = form;
  const { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset } =
    useFormFeedback(form.setError);

  const onSubmit = handleSubmit(async (values) => {
    reset();
    setPhotoError(undefined);
    const body = new FormData();
    for (const [key, value] of Object.entries(values)) body.set(key, String(value ?? ''));
    if (photo) body.set('photo', photo);
    try {
      await api.upload(endpoint, body);
      toast.success(`${values.fullName} added to the pickup list`);
      form.reset();
      setPhoto(null);
      setInputKey((n) => n + 1);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError && error.byField.photo) setPhotoError(error.byField.photo);
      onServerError(error);
    }
  }, onInvalid);

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      <ErrorSummary ref={bindSummary} errors={summary} idFor={id} />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Not added">
          {formError}
        </InlineAlert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id={id('fullName')}
          label="Full name"
          required
          error={formState.errors.fullName?.message}
        >
          <Input autoComplete="off" {...register('fullName')} />
        </Field>
        <Field
          id={id('relationship')}
          label="Who they are"
          required
          hint="e.g. Aunt, Grandfather, Family driver"
          error={formState.errors.relationship?.message}
        >
          <Input {...register('relationship')} />
        </Field>
        <Field id={id('phone')} label="Phone" required error={formState.errors.phone?.message}>
          <Input type="tel" autoComplete="off" {...register('phone')} />
        </Field>
        <Field
          id={id('validUntil')}
          label="Until"
          hint="Optional: for a holiday helper, say"
          error={formState.errors.validUntil?.message}
        >
          <Input type="date" {...register('validUntil')} />
        </Field>
      </div>
      <Field
        id={id('idNote')}
        label="How the gate can check it is them"
        hint="Optional, e.g. Will show a driver's licence"
        error={formState.errors.idNote?.message}
      >
        <Input {...register('idNote')} />
      </Field>
      <Field
        id={id('photo')}
        label="Photo"
        hint="Optional. A clear face photo, JPEG or PNG. Only school staff can see it."
        error={photoError}
      >
        <Input
          key={inputKey}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => setPhoto(event.target.files?.[0] ?? null)}
        />
      </Field>
      <div>
        <Button type="submit" loading={formState.isSubmitting}>
          <UserPlus aria-hidden size={16} strokeWidth={1.75} /> Add to the list
        </Button>
      </div>
    </form>
  );
};
