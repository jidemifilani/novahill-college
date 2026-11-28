'use client';

import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { PasswordInput } from '@/components/forms/password-field';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Checkbox, ErrorSummary, Field, Input, Switch } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import type { PaymentSettingsInput, PaymentSettingsOutput } from '@/lib/validation/payments';

type Saved = { paystack: string | null; flutterwave: string | null; flutterwaveHash: boolean };

const id = (field: string) => `payments-${field.replaceAll('.', '-')}`;

const keyInputProps = {
  autoComplete: 'off',
  spellCheck: false,
  className: 'font-mono',
} as const;

/**
 * Online payment settings. Secret fields are write-only: they start empty,
 * and leaving one empty keeps the saved value. Saving asks for the admin's
 * password, because these keys decide where the school's money goes.
 */
export const PaymentSettingsForm = ({
  defaults,
  saved,
}: {
  defaults: {
    paystack: { enabled: boolean; publicKey: string };
    flutterwave: { enabled: boolean; publicKey: string };
  };
  saved: Saved;
}) => {
  const router = useRouter();
  const blank: PaymentSettingsInput = {
    paystack: { ...defaults.paystack, secretKey: '', removeKeys: false },
    flutterwave: { ...defaults.flutterwave, secretKey: '', secretHash: '', removeKeys: false },
    currentPassword: '',
  };
  const form = useForm<PaymentSettingsInput, unknown, PaymentSettingsOutput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/payments').then((module) => module.paymentSettingsSchema),
    ),
    defaultValues: blank,
    mode: 'onBlur',
  });
  const { register, control, formState } = form;
  const errors = formState.errors;
  const { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset } =
    useFormFeedback(form.setError);

  const onSubmit = form.handleSubmit(async (values) => {
    reset();
    try {
      await api.put('/api/admin/payments/settings', values);
      toast.success('Payment settings saved');
      // Secrets and the password never stay in the form after saving.
      form.reset({
        ...values,
        paystack: { ...values.paystack, secretKey: '', removeKeys: false },
        flutterwave: { ...values.flutterwave, secretKey: '', secretHash: '', removeKeys: false },
        currentPassword: '',
      });
      router.refresh();
    } catch (error) {
      form.setValue('currentPassword', '');
      onServerError(error);
    }
  }, onInvalid);

  const secretPlaceholder = (last4: string | null) =>
    last4 ? `Saved key ending ${last4}. Leave blank to keep it.` : 'Paste the secret key';

  return (
    <form noValidate onSubmit={onSubmit} className="flex max-w-3xl flex-col gap-5">
      <ErrorSummary ref={bindSummary} errors={summary} idFor={id} />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
          {formError}
        </InlineAlert>
      ) : null}

      <Card
        as="section"
        aria-labelledby="paystack-settings-heading"
        className="flex flex-col gap-5"
      >
        <h2 id="paystack-settings-heading" className="text-fg text-lg font-semibold">
          Paystack
        </h2>
        <Controller
          control={control}
          name="paystack.enabled"
          render={({ field }) => (
            <Switch
              id={id('paystack.enabled')}
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
              label="Take payments with Paystack"
              description="Card, bank transfer and USSD on Paystack's checkout page."
            />
          )}
        />
        <Field
          id={id('paystack.publicKey')}
          label="Public key"
          hint="Paystack dashboard → Settings → API Keys & Webhooks. Starts pk_test_ or pk_live_."
          error={errors.paystack?.publicKey?.message}
        >
          <Input {...keyInputProps} {...register('paystack.publicKey')} />
        </Field>
        <Field
          id={id('paystack.secretKey')}
          label="Secret key"
          hint="Starts sk_test_ or sk_live_. Stored encrypted and never shown again."
          error={errors.paystack?.secretKey?.message}
        >
          <Input
            type="password"
            {...keyInputProps}
            autoComplete="new-password"
            placeholder={secretPlaceholder(saved.paystack)}
            {...register('paystack.secretKey')}
          />
        </Field>
        {saved.paystack ? (
          <Controller
            control={control}
            name="paystack.removeKeys"
            render={({ field }) => (
              <Checkbox
                id={id('paystack.removeKeys')}
                checked={Boolean(field.value)}
                onCheckedChange={field.onChange}
                label="Remove the saved Paystack keys (this also switches Paystack off)"
              />
            )}
          />
        ) : null}
      </Card>

      <Card
        as="section"
        aria-labelledby="flutterwave-settings-heading"
        className="flex flex-col gap-5"
      >
        <h2 id="flutterwave-settings-heading" className="text-fg text-lg font-semibold">
          Flutterwave
        </h2>
        <Controller
          control={control}
          name="flutterwave.enabled"
          render={({ field }) => (
            <Switch
              id={id('flutterwave.enabled')}
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
              label="Take payments with Flutterwave"
              description="Card, bank transfer, USSD and more on Flutterwave's checkout page."
            />
          )}
        />
        <Field
          id={id('flutterwave.publicKey')}
          label="Public key"
          hint="Flutterwave dashboard → Settings → API keys. Looks like FLWPUBK_TEST-…-X."
          error={errors.flutterwave?.publicKey?.message}
        >
          <Input {...keyInputProps} {...register('flutterwave.publicKey')} />
        </Field>
        <Field
          id={id('flutterwave.secretKey')}
          label="Secret key"
          hint="Looks like FLWSECK_TEST-…-X. Stored encrypted and never shown again."
          error={errors.flutterwave?.secretKey?.message}
        >
          <Input
            type="password"
            {...keyInputProps}
            autoComplete="new-password"
            placeholder={secretPlaceholder(saved.flutterwave)}
            {...register('flutterwave.secretKey')}
          />
        </Field>
        <Field
          id={id('flutterwave.secretHash')}
          label="Webhook secret hash"
          hint="Make up a long random phrase, enter it here and in Flutterwave → Settings → Webhooks."
          error={errors.flutterwave?.secretHash?.message}
        >
          <Input
            type="password"
            {...keyInputProps}
            autoComplete="new-password"
            placeholder={
              saved.flutterwaveHash ? 'Saved. Leave blank to keep it.' : 'At least 12 characters'
            }
            {...register('flutterwave.secretHash')}
          />
        </Field>
        {saved.flutterwave ? (
          <Controller
            control={control}
            name="flutterwave.removeKeys"
            render={({ field }) => (
              <Checkbox
                id={id('flutterwave.removeKeys')}
                checked={Boolean(field.value)}
                onCheckedChange={field.onChange}
                label="Remove the saved Flutterwave keys (this also switches Flutterwave off)"
              />
            )}
          />
        ) : null}
      </Card>

      <Card className="flex flex-col gap-4">
        <Field
          id={id('currentPassword')}
          label="Your password"
          required
          hint="Payment keys decide where the school's money goes, so we ask again."
          error={errors.currentPassword?.message}
        >
          <PasswordInput autoComplete="current-password" {...register('currentPassword')} />
        </Field>
        <div>
          <Button type="submit" loading={formState.isSubmitting}>
            Save payment settings
          </Button>
        </div>
      </Card>
    </form>
  );
};
