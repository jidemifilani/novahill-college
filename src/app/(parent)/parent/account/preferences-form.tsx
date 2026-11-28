'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Checkbox, Field, Input } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { ApiError, api, toErrorMessage } from '@/lib/client/api';

type Channel = 'WHATSAPP' | 'SMS' | 'EMAIL';

const OPTIONS: { value: Channel; label: string; hint: string }[] = [
  {
    value: 'WHATSAPP',
    label: 'WhatsApp',
    hint: 'Falls back to SMS if WhatsApp cannot be reached.',
  },
  { value: 'SMS', label: 'SMS', hint: 'Works on any phone, no data needed.' },
  { value: 'EMAIL', label: 'Email only', hint: 'No messages to your phone.' },
];

/** How the school reaches this parent. Email is always sent as well. */
export const PreferencesForm = ({
  phone: initialPhone,
  channel: initialChannel,
  newsletter: initialNewsletter,
}: {
  phone: string;
  channel: Channel;
  newsletter: boolean;
}) => {
  const router = useRouter();
  const [phone, setPhone] = useState(initialPhone);
  const [channel, setChannel] = useState<Channel>(initialChannel);
  const [newsletter, setNewsletter] = useState(initialNewsletter);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | undefined>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setPhoneError(undefined);
    try {
      await api.put('/api/parent/preferences', { phone, preferredChannel: channel, newsletter });
      toast.success('Preferences saved');
      router.refresh();
    } catch (failure) {
      if (failure instanceof ApiError && failure.byField.phone)
        setPhoneError(failure.byField.phone);
      else setError(toErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      {error ? (
        <InlineAlert tone="danger" title="Not saved">
          {error}
        </InlineAlert>
      ) : null}
      <Field
        id="pref-phone"
        label="Mobile number"
        hint="For WhatsApp and SMS, for example 0803 123 4567."
        error={phoneError}
      >
        <Input
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
        />
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-fg mb-1 text-sm font-medium">Send quick updates by</legend>
        {OPTIONS.map((option) => (
          <label
            key={option.value}
            className="border-line has-[:checked]:border-accent has-[:checked]:bg-accent-soft flex min-h-11 cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5"
          >
            <input
              type="radio"
              name="channel"
              value={option.value}
              checked={channel === option.value}
              onChange={() => setChannel(option.value)}
              className="accent-accent mt-1 size-4"
            />
            <span className="flex flex-col">
              <span className="text-fg text-sm font-medium">{option.label}</span>
              <span className="text-muted text-sm">{option.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <Checkbox
        id="pref-newsletter"
        checked={newsletter}
        onCheckedChange={setNewsletter}
        label="Email me the termly newsletter (school news, three or four times a year)"
      />
      <div>
        <Button type="submit" loading={busy}>
          Save preferences
        </Button>
      </div>
    </form>
  );
};
