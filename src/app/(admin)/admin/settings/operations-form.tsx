'use client';

import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import type { OperationsInput, OperationsOutput } from '@/lib/validation/admin';

const id = (field: string) => `ops-${field}`;

/** Data protection, admission fees, bank details, contact channels, safeguarding. */
export const OperationsForm = ({
  defaults,
  canEdit,
}: {
  defaults: OperationsInput;
  canEdit: boolean;
}) => {
  const router = useRouter();
  const form = useForm<OperationsInput, unknown, OperationsOutput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/admin').then((module) => module.operationsSchema),
    ),
    defaultValues: defaults,
    mode: 'onBlur',
  });
  const { register, formState } = form;
  const errors = formState.errors;
  const {
    summary,
    formError,
    bindSummary,
    bindAlert,
    onInvalid,
    onServerError,
    reset: resetFeedback,
  } = useFormFeedback(form.setError);
  const number = { valueAsNumber: true } as const;

  const onSubmit = form.handleSubmit(async (values) => {
    resetFeedback();
    try {
      await api.put('/api/admin/settings/operations', values);
      toast.success('Operations settings saved');
      router.refresh();
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className="mt-8 flex flex-col gap-4"
      aria-labelledby="ops-heading"
    >
      <h2 id="ops-heading" className="text-title text-fg">
        Operations
      </h2>
      <ErrorSummary ref={bindSummary} errors={summary} idFor={id} />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
          {formError}
        </InlineAlert>
      ) : null}
      <fieldset disabled={!canEdit} className="contents">
        <div className="grid gap-4 xl:grid-cols-2">
          <Card className="flex flex-col gap-5">
            <h3 className="text-fg text-lg font-semibold">Data protection</h3>
            <p className="text-muted -mt-3 text-sm">
              Shown on the privacy notice. The nightly clean-up uses the two periods.
            </p>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                id={id('dpoName')}
                label="Data protection contact"
                error={errors.dpoName?.message}
              >
                <Input {...register('dpoName')} />
              </Field>
              <Field id={id('dpoEmail')} label="Their email" error={errors.dpoEmail?.message}>
                <Input type="email" {...register('dpoEmail')} />
              </Field>
              <Field
                id={id('applicationRetentionMonths')}
                label="Keep unsuccessful applications (months)"
                error={errors.applicationRetentionMonths?.message}
              >
                <Input type="number" {...register('applicationRetentionMonths', number)} />
              </Field>
              <Field
                id={id('messageRetentionMonths')}
                label="Keep contact messages (months)"
                error={errors.messageRetentionMonths?.message}
              >
                <Input type="number" {...register('messageRetentionMonths', number)} />
              </Field>
            </div>
          </Card>
          <Card className="flex flex-col gap-5">
            <h3 className="text-fg text-lg font-semibold">Admission fees</h3>
            <p className="text-muted -mt-3 text-sm">Enter 0 for no fee. Amounts are in naira.</p>
            <div className="grid gap-5 sm:grid-cols-3">
              <Field
                id={id('applicationFeeNaira')}
                label="Application fee (₦)"
                error={errors.applicationFeeNaira?.message}
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  {...register('applicationFeeNaira', number)}
                />
              </Field>
              <Field
                id={id('acceptanceFeeNaira')}
                label="Acceptance fee (₦)"
                error={errors.acceptanceFeeNaira?.message}
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  {...register('acceptanceFeeNaira', number)}
                />
              </Field>
              <Field
                id={id('offerAcceptanceDays')}
                label="Days to accept an offer"
                error={errors.offerAcceptanceDays?.message}
              >
                <Input type="number" {...register('offerAcceptanceDays', number)} />
              </Field>
            </div>
          </Card>
          <Card className="flex flex-col gap-5">
            <h3 className="text-fg text-lg font-semibold">Bank transfer details</h3>
            <p className="text-muted -mt-3 text-sm">
              Shown on invoices and offer letters for parents who pay by transfer.
            </p>
            <div className="grid gap-5 sm:grid-cols-3">
              <Field id={id('bankName')} label="Bank" error={errors.bankName?.message}>
                <Input {...register('bankName')} />
              </Field>
              <Field
                id={id('bankAccountName')}
                label="Account name"
                error={errors.bankAccountName?.message}
              >
                <Input {...register('bankAccountName')} />
              </Field>
              <Field
                id={id('bankAccountNumber')}
                label="Account number"
                error={errors.bankAccountNumber?.message}
              >
                <Input inputMode="numeric" {...register('bankAccountNumber')} />
              </Field>
            </div>
          </Card>
          <Card className="flex flex-col gap-5">
            <h3 className="text-fg text-lg font-semibold">Contact channels and safeguarding</h3>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                id={id('whatsappNumber')}
                label="WhatsApp number for parents"
                hint="Shows a chat button on admissions pages"
                error={errors.whatsappNumber?.message}
              >
                <Input type="tel" {...register('whatsappNumber')} />
              </Field>
              <Field
                id={id('tourVideoUrl')}
                label="Virtual tour video"
                hint="A YouTube link"
                error={errors.tourVideoUrl?.message}
              >
                <Input type="url" {...register('tourVideoUrl')} />
              </Field>
              <Field
                id={id('safeguardingLeadName')}
                label="Safeguarding lead"
                error={errors.safeguardingLeadName?.message}
              >
                <Input {...register('safeguardingLeadName')} />
              </Field>
              <Field
                id={id('safeguardingEmail')}
                label="Safeguarding email"
                hint="Concerns sent through the website go here"
                error={errors.safeguardingEmail?.message}
              >
                <Input type="email" {...register('safeguardingEmail')} />
              </Field>
            </div>
          </Card>
        </div>
      </fieldset>
      {canEdit ? (
        <div>
          <Button type="submit" loading={formState.isSubmitting}>
            Save operations settings
          </Button>
        </div>
      ) : null}
    </form>
  );
};
