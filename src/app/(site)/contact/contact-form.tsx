'use client';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { Send } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert, SuccessMark } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input, Select, Textarea } from '@/components/ui/form';
import { toast } from '@/components/ui/toast';
import { trackGoal } from '@/lib/client/analytics';
import { api } from '@/lib/client/api';
import { MESSAGE_TOPIC_LABEL } from '@/lib/labels';
import { TOPIC_VALUES } from '@/lib/validation/values';
import type { ContactInput } from '@/lib/validation/public';

const id = (field: string) => `contact-${field}`;

export const ContactForm = ({ initialTopic }: { initialTopic: ContactInput['topic'] }) => {
  const [sent, setSent] = useState(false);
  const form = useForm<ContactInput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/public').then((module) => module.contactSchema),
    ),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      topic: initialTopic,
      subject: '',
      body: '',
      website: '',
    },
    mode: 'onBlur',
  });
  const { register, handleSubmit, formState, reset } = form;
  const {
    summary: feedbackSummary,
    formError,
    bindSummary,
    bindAlert,
    onInvalid,
    onServerError,
    reset: resetFeedback,
  } = useFormFeedback(form.setError);

  const onSubmit = handleSubmit(async (values) => {
    resetFeedback();
    try {
      await api.post('/api/public/contact', values);
      toast.success('Message sent', { description: 'We reply within one working day.' });
      trackGoal('Enquiry sent', { topic: values.topic });
      setSent(true);
      reset();
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  if (sent) {
    return (
      <div className="rise-in flex flex-col items-center gap-4 py-8 text-center" role="status">
        <SuccessMark />
        <h2 className="text-title text-fg">Thank you, your message is with us</h2>
        <p className="text-muted max-w-md">
          The right person will reply by email, usually within one working day.
        </p>
        <Button variant="secondary" onClick={() => setSent(false)}>
          Send another message
        </Button>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
      <ErrorSummary ref={bindSummary} errors={feedbackSummary} idFor={id} />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Your message was not sent">
          {formError}
        </InlineAlert>
      ) : null}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={id('website')}>Leave this field empty</label>
        <input id={id('website')} tabIndex={-1} autoComplete="off" {...register('website')} />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id={id('name')} label="Your name" required error={formState.errors.name?.message}>
          <Input autoComplete="name" {...register('name')} />
        </Field>
        <Field
          id={id('email')}
          label="Email address"
          required
          error={formState.errors.email?.message}
        >
          <Input type="email" inputMode="email" autoComplete="email" {...register('email')} />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          id={id('phone')}
          label="Phone"
          hint="Optional, if you prefer a call"
          error={formState.errors.phone?.message}
        >
          <Input type="tel" inputMode="tel" autoComplete="tel" {...register('phone')} />
        </Field>
        <Field
          id={id('topic')}
          label="What is it about?"
          required
          error={formState.errors.topic?.message}
        >
          <Select {...register('topic')}>
            {TOPIC_VALUES.map((topic) => (
              <option key={topic} value={topic}>
                {MESSAGE_TOPIC_LABEL[topic]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field id={id('subject')} label="Subject" required error={formState.errors.subject?.message}>
        <Input {...register('subject')} />
      </Field>
      <Field
        id={id('body')}
        label="Message"
        required
        hint="At least 20 characters"
        error={formState.errors.body?.message}
      >
        <Textarea rows={6} {...register('body')} />
      </Field>
      <div>
        <Button type="submit" size="lg" loading={formState.isSubmitting}>
          <Send aria-hidden size={16} strokeWidth={1.75} /> Send message
        </Button>
      </div>
    </form>
  );
};
