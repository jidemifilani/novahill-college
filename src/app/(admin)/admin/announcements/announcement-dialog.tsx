'use client';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { Pencil, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Field, Input, Select, Switch, Textarea } from '@/components/ui/form';
import { Dialog } from '@/components/ui/dialog';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import type { AnnouncementInput, AnnouncementOutput } from '@/lib/validation/admin';

export const AnnouncementDialog = ({
  announcementId,
  defaults,
  classes,
}: {
  announcementId?: string;
  defaults: AnnouncementInput;
  classes: { id: string; name: string }[];
}) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<AnnouncementInput, unknown, AnnouncementOutput>({
    resolver: lazyResolver(() =>
      import('@/lib/validation/admin').then((module) => module.announcementSchema),
    ),
    defaultValues: defaults,
  });
  const {
    formError,
    bindAlert,
    onServerError,
    reset: resetFeedback,
  } = useFormFeedback(form.setError);
  const { register, control, formState } = form;

  const onSubmit = form.handleSubmit(async (values) => {
    resetFeedback();
    try {
      if (announcementId) await api.patch(`/api/admin/announcements/${announcementId}`, values);
      else await api.post('/api/admin/announcements', values);
      toast.success(announcementId ? 'Notice updated' : 'Notice posted to the portal');
      setOpen(false);
      if (!announcementId) form.reset(defaults);
      router.refresh();
    } catch (error) {
      onServerError(error);
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={announcementId ? 'Edit notice' : 'Post a notice'}
      description="Students see notices on their portal home page."
      trigger={
        announcementId ? (
          <Button variant="ghost" size="sm" aria-label="Edit notice">
            <Pencil aria-hidden size={16} strokeWidth={1.75} /> Edit
          </Button>
        ) : (
          <Button size="sm">
            <Plus aria-hidden size={16} strokeWidth={1.75} /> Post a notice
          </Button>
        )
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {formError ? (
          <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
            {formError}
          </InlineAlert>
        ) : null}
        <Field id="notice-title" label="Title" required error={formState.errors.title?.message}>
          <Input {...register('title')} />
        </Field>
        <Field id="notice-body" label="Message" required error={formState.errors.body?.message}>
          <Textarea rows={5} {...register('body')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="notice-class" label="Who sees it" error={formState.errors.classId?.message}>
            <Select {...register('classId')}>
              <option value="">Every student</option>
              {classes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            id="notice-expires"
            label="Hide after"
            hint="Optional"
            error={formState.errors.expiresAt?.message}
          >
            <Input type="datetime-local" {...register('expiresAt')} />
          </Field>
        </div>
        <Controller
          control={control}
          name="pinned"
          render={({ field }) => (
            <Switch
              id="notice-pinned"
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
              label="Pin to the top"
            />
          )}
        />
        <div className="flex justify-end">
          <Button type="submit" loading={formState.isSubmitting}>
            {announcementId ? 'Save' : 'Post notice'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
