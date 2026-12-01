'use client';

import { useRouter } from 'next/navigation';

import { Controller, lazySchema, useForm } from '@/components/forms/form-lite';
import { PasswordInput } from '@/components/forms/password-field';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Checkbox, ErrorSummary, Field, Input, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';

type Values = {
  enabled: boolean;
  phoneNumberId: string;
  accessToken: string;
  appSecret: string;
  removeKeys: boolean;
  botEnabled: boolean;
  welcome: string;
  aiEnabled: boolean;
  aiKey: string;
  removeAiKey: boolean;
  aiDailyLimit: string;
  currentPassword: string;
};

const id = (field: string) => `wa-${field}`;
const keyProps = { autoComplete: 'new-password', spellCheck: false, className: 'font-mono' };
const BLANK = {
  accessToken: '',
  appSecret: '',
  aiKey: '',
  removeKeys: false,
  removeAiKey: false,
  currentPassword: '',
};

/** Secret fields are write-only: they start empty, and an empty one keeps the saved value. */
export const SettingsForm = ({
  defaults,
  saved,
  fromEnv,
}: {
  defaults: Pick<Values, 'enabled' | 'phoneNumberId' | 'botEnabled' | 'welcome' | 'aiEnabled'> & {
    aiDailyLimit: number;
  };
  saved: { token: string | null; appSecret: string | null; aiKey: string | null };
  fromEnv: { token: boolean; appSecret: boolean; aiKey: boolean };
}) => {
  const router = useRouter();
  const form = useForm<Values>({
    shouldFocusError: false,
    resolver: lazySchema(() =>
      import('@/lib/validation/whatsapp').then((module) => module.whatsAppSettingsSchema),
    ) as never,
    defaultValues: { ...defaults, ...BLANK, aiDailyLimit: String(defaults.aiDailyLimit) },
    mode: 'onBlur',
  });
  const { register, control, formState, handleSubmit } = form;
  const { errors } = formState;
  const { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset } =
    useFormFeedback(form.setError);

  const onSubmit = handleSubmit(async (values) => {
    reset();
    try {
      await api.put('/api/admin/whatsapp/settings', values);
      toast.success('WhatsApp settings saved');
      // Keys and the password never stay in the form after saving.
      form.reset({ ...values, ...BLANK, aiDailyLimit: String(values.aiDailyLimit) });
      router.refresh();
    } catch (error) {
      form.setValue('currentPassword', '');
      onServerError(error);
    }
  }, onInvalid);

  const placeholder = (last4: string | null, env: boolean, empty: string) =>
    last4
      ? `Saved, ending ${last4}. Leave blank to keep it.`
      : env
        ? 'Set on the server. Leave blank to keep it.'
        : empty;

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
      <ErrorSummary ref={bindSummary} errors={summary} idFor={id} />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
          {formError}
        </InlineAlert>
      ) : null}

      <Card as="section" aria-labelledby="wa-keys-heading" className="flex flex-col gap-5">
        <h2 id="wa-keys-heading" className="text-fg text-lg font-semibold">
          The school’s number
        </h2>
        <Controller
          control={control}
          name="enabled"
          render={({ field }) => (
            <Switch
              id={id('enabled')}
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
              label="Use WhatsApp"
              description="The bot answers on this number, and the school’s notifications go out from it."
            />
          )}
        />
        <Field
          id={id('phoneNumberId')}
          label="Phone number ID"
          hint="WhatsApp, API Setup. A long number, not the phone number itself."
          error={errors.phoneNumberId?.message}
        >
          <Input
            inputMode="numeric"
            autoComplete="off"
            className="font-mono"
            {...register('phoneNumberId')}
          />
        </Field>
        <Field
          id={id('accessToken')}
          label="Access token"
          hint="Stored encrypted and never shown again."
          error={errors.accessToken?.message}
        >
          <Input
            type="password"
            {...keyProps}
            placeholder={placeholder(saved.token, fromEnv.token, 'Paste the permanent token')}
            {...register('accessToken')}
          />
        </Field>
        <Field
          id={id('appSecret')}
          label="App secret"
          hint="App settings, Basic. Proves that incoming messages are from Meta."
          error={errors.appSecret?.message}
        >
          <Input
            type="password"
            {...keyProps}
            placeholder={placeholder(saved.appSecret, fromEnv.appSecret, 'Paste the app secret')}
            {...register('appSecret')}
          />
        </Field>
        {saved.token || saved.appSecret ? (
          <Controller
            control={control}
            name="removeKeys"
            render={({ field }) => (
              <Checkbox
                id={id('removeKeys')}
                checked={Boolean(field.value)}
                onCheckedChange={field.onChange}
                label="Remove the saved keys (this also switches WhatsApp off)"
              />
            )}
          />
        ) : null}
      </Card>

      <Card as="section" aria-labelledby="wa-bot-heading" className="flex flex-col gap-5">
        <h2 id="wa-bot-heading" className="text-fg text-lg font-semibold">
          The bot
        </h2>
        <Controller
          control={control}
          name="botEnabled"
          render={({ field }) => (
            <Switch
              id={id('botEnabled')}
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
              label="Answer automatically"
              description="Off: every message waits for a member of staff."
            />
          )}
        />
        <Field
          id={id('welcome')}
          label="Welcome message"
          hint="Optional. Shown above the menu instead of the standard greeting."
          error={errors.welcome?.message}
        >
          <Textarea rows={3} maxLength={500} {...register('welcome')} />
        </Field>
      </Card>

      <Card as="section" aria-labelledby="wa-ai-heading" className="flex flex-col gap-5">
        <h2 id="wa-ai-heading" className="text-fg text-lg font-semibold">
          AI answers
        </h2>
        <p className="text-muted text-sm">
          For questions the menu does not cover, Claude can answer from the website’s public pages.
          It never sees a student, a parent, a balance or a result. What people type in those
          questions is sent to Anthropic, and the privacy notice says so while this is on.
        </p>
        <Controller
          control={control}
          name="aiEnabled"
          render={({ field }) => (
            <Switch
              id={id('aiEnabled')}
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
              label="Answer other questions with AI"
            />
          )}
        />
        <Field
          id={id('aiKey')}
          label="Claude API key"
          hint="From platform.claude.com. Stored encrypted and never shown again."
          error={errors.aiKey?.message}
        >
          <Input
            type="password"
            {...keyProps}
            placeholder={placeholder(saved.aiKey, fromEnv.aiKey, 'sk-ant-…')}
            {...register('aiKey')}
          />
        </Field>
        <Field
          id={id('aiDailyLimit')}
          label="Most AI answers in a day"
          hint="Limits what it can cost. After this many the bot offers its menu instead."
          error={errors.aiDailyLimit?.message}
        >
          <Input inputMode="numeric" autoComplete="off" {...register('aiDailyLimit')} />
        </Field>
        {saved.aiKey ? (
          <Controller
            control={control}
            name="removeAiKey"
            render={({ field }) => (
              <Checkbox
                id={id('removeAiKey')}
                checked={Boolean(field.value)}
                onCheckedChange={field.onChange}
                label="Remove the saved Claude key (this also switches AI answers off)"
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
          hint="Whoever holds these keys can write to families as the school, so we ask again."
          error={errors.currentPassword?.message}
        >
          <PasswordInput autoComplete="current-password" {...register('currentPassword')} />
        </Field>
        <div>
          <Button type="submit" loading={formState.isSubmitting}>
            Save WhatsApp settings
          </Button>
        </div>
      </Card>
    </form>
  );
};
