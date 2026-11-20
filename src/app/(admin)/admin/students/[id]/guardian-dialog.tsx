'use client';

import { UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { InlineAlert } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import type { GuardianInviteInput, GuardianInviteOutput } from '@/lib/validation/parent';

/** Links a parent to this student and, for a new account, emails an activation link. */
export const GuardianDialog = ({
  studentId,
  defaults,
}: {
  studentId: string;
  defaults: GuardianInviteInput;
}) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<GuardianInviteInput, unknown, GuardianInviteOutput>({
    resolver: lazyResolver(() =>
      import('@/lib/validation/parent').then((module) => module.guardianInviteSchema),
    ),
    defaultValues: defaults,
  });
  const {
    formError,
    bindAlert,
    onServerError,
    reset: resetFeedback,
  } = useFormFeedback(form.setError);
  const { register, formState } = form;

  const onSubmit = form.handleSubmit(async (values) => {
    resetFeedback();
    try {
      const result = await api.post<{ invited: boolean; created: boolean }>(
        `/api/admin/students/${studentId}/guardians`,
        values,
      );
      toast.success(result.invited ? 'Parent invited' : 'Parent linked', {
        description: result.invited
          ? `An activation link was emailed to ${values.email}.`
          : 'They already have an account and will see this child when they next sign in.',
      });
      setOpen(false);
      form.reset({ ...defaults, email: '', firstName: '', lastName: '', phone: '' });
      router.refresh();
    } catch (error) {
      onServerError(error);
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="Add a parent"
      description="One parent account covers all of their children. If the email already has an account, this child is simply added to it."
      trigger={
        <Button size="sm" variant="secondary">
          <UserPlus aria-hidden size={16} strokeWidth={1.75} /> Add a parent
        </Button>
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {formError ? (
          <InlineAlert ref={bindAlert} tone="danger" title="Not added">
            {formError}
          </InlineAlert>
        ) : null}
        <Field id="guardian-email" label="Email" required error={formState.errors.email?.message}>
          <Input type="email" autoComplete="off" {...register('email')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="guardian-first"
            label="First name"
            required
            error={formState.errors.firstName?.message}
          >
            <Input {...register('firstName')} />
          </Field>
          <Field
            id="guardian-last"
            label="Last name"
            required
            error={formState.errors.lastName?.message}
          >
            <Input {...register('lastName')} />
          </Field>
          <Field
            id="guardian-phone"
            label="Mobile"
            hint="For WhatsApp and SMS"
            error={formState.errors.phone?.message}
          >
            <Input type="tel" {...register('phone')} />
          </Field>
          <Field
            id="guardian-relationship"
            label="Relationship"
            required
            error={formState.errors.relationship?.message}
          >
            <Input list="guardian-relationships" {...register('relationship')} />
          </Field>
        </div>
        <datalist id="guardian-relationships">
          {['Mother', 'Father', 'Guardian', 'Aunt', 'Uncle', 'Grandparent', 'Sibling'].map(
            (value) => (
              <option key={value} value={value} />
            ),
          )}
        </datalist>
        <div className="flex justify-end">
          <Button type="submit" loading={formState.isSubmitting}>
            Add and invite
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
