'use client';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { KeyRound, LogOut, Unlock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { ApiAction, SecretReveal } from '@/components/admin/api-action';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Checkbox, ErrorSummary, Field, Input, Select } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api, toErrorMessage } from '@/lib/client/api';
import type {
  UserCreateInput,
  UserCreateOutput,
  UserUpdateInput,
  UserUpdateOutput,
} from '@/lib/validation/admin';

type RoleOption = { key: string; name: string; description: string | null; grantable: boolean };

const RolePicker = ({
  roles,
  value,
  onChange,
  error,
  idPrefix,
}: {
  roles: RoleOption[];
  value: string[];
  onChange: (next: string[]) => void;
  error?: string | undefined;
  idPrefix: string;
}) => (
  <fieldset className="flex flex-col gap-3">
    <legend className="text-fg mb-1 text-sm font-medium">Roles</legend>
    {roles.map((role) => (
      <div key={role.key} className={role.grantable ? undefined : 'opacity-60'}>
        <Checkbox
          id={`${idPrefix}-${role.key}`}
          checked={value.includes(role.key)}
          onCheckedChange={(checked) => {
            if (!role.grantable) return;
            onChange(checked ? [...value, role.key] : value.filter((key) => key !== role.key));
          }}
          label={
            <>
              <span className="font-semibold">{role.name}</span>
              {role.description ? (
                <span className="text-muted block">{role.description}</span>
              ) : null}
              {!role.grantable ? (
                <span className="text-subtle block">
                  Outranks your own role, so you cannot grant it.
                </span>
              ) : null}
            </>
          }
        />
      </div>
    ))}
    {error ? <p className="text-danger text-sm font-medium">{error}</p> : null}
  </fieldset>
);

export const NewStaffForm = ({ roles }: { roles: RoleOption[] }) => {
  const router = useRouter();
  const [created, setCreated] = useState<{ id: string; temporaryPassword: string } | null>(null);
  const form = useForm<UserCreateInput, unknown, UserCreateOutput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/admin').then((module) => module.userCreateSchema),
    ),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      jobTitle: '',
      roleKeys: [],
    },
  });
  const {
    summary: feedbackSummary,
    formError,
    bindSummary,
    bindAlert,
    onInvalid,
    onServerError,
    reset: resetFeedback,
  } = useFormFeedback(form.setError);
  const roleKeys = useWatch({ control: form.control, name: 'roleKeys' });

  const onSubmit = form.handleSubmit(async (values) => {
    resetFeedback();
    try {
      const result = await api.post<{ id: string; temporaryPassword: string }>(
        '/api/admin/users',
        values,
      );
      toast.success('Staff account created', {
        description: 'A welcome email with the temporary password has been sent.',
      });
      setCreated(result);
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  if (created) {
    return (
      <Card className="flex max-w-2xl flex-col gap-4">
        <InlineAlert tone="success" title="Account created" live={false}>
          They must choose their own password the first time they sign in.
        </InlineAlert>
        <SecretReveal
          label="Temporary password"
          value={created.temporaryPassword}
          note="Shown once only. It was also emailed to them."
        />
        <div>
          <Button onClick={() => router.push(`/admin/staff/${created.id}`)}>
            Open their account
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex max-w-3xl flex-col gap-4">
      <ErrorSummary
        ref={bindSummary}
        errors={feedbackSummary}
        idFor={(field) => `staff-${field}`}
      />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Not created">
          {formError}
        </InlineAlert>
      ) : null}
      <Card className="flex flex-col gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            id="staff-firstName"
            label="First name"
            required
            error={form.formState.errors.firstName?.message}
          >
            <Input {...form.register('firstName')} />
          </Field>
          <Field
            id="staff-lastName"
            label="Surname"
            required
            error={form.formState.errors.lastName?.message}
          >
            <Input {...form.register('lastName')} />
          </Field>
          <Field
            id="staff-email"
            label="Work email"
            required
            error={form.formState.errors.email?.message}
          >
            <Input type="email" {...form.register('email')} />
          </Field>
          <Field id="staff-phone" label="Phone" error={form.formState.errors.phone?.message}>
            <Input type="tel" {...form.register('phone')} />
          </Field>
        </div>
        <Field
          id="staff-jobTitle"
          label="Job title"
          error={form.formState.errors.jobTitle?.message}
        >
          <Input {...form.register('jobTitle')} />
        </Field>
        <RolePicker
          idPrefix="staff-role"
          roles={roles}
          value={roleKeys}
          onChange={(next) => form.setValue('roleKeys', next, { shouldValidate: true })}
          error={form.formState.errors.roleKeys?.message}
        />
      </Card>
      <div>
        <Button type="submit" loading={form.formState.isSubmitting}>
          Create account
        </Button>
      </div>
    </form>
  );
};

export const EditStaffForm = ({
  userId,
  defaults,
  isSelf,
}: {
  userId: string;
  defaults: UserUpdateInput;
  isSelf: boolean;
}) => {
  const router = useRouter();
  const form = useForm<UserUpdateInput, unknown, UserUpdateOutput>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/validation/admin').then((module) => module.userUpdateSchema),
    ),
    defaultValues: defaults,
  });
  const {
    formError,
    bindAlert,
    onServerError,
    reset: resetFeedback,
  } = useFormFeedback(form.setError);
  const onSubmit = form.handleSubmit(async (values) => {
    resetFeedback();
    try {
      await api.patch(`/api/admin/users/${userId}`, values);
      toast.success(
        values.status === 'SUSPENDED' ? 'Account suspended and signed out' : 'Details saved',
      );
      router.refresh();
    } catch (error) {
      onServerError(error);
    }
  });
  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
          {formError}
        </InlineAlert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="edit-firstName"
          label="First name"
          error={form.formState.errors.firstName?.message}
        >
          <Input {...form.register('firstName')} />
        </Field>
        <Field id="edit-lastName" label="Surname" error={form.formState.errors.lastName?.message}>
          <Input {...form.register('lastName')} />
        </Field>
        <Field id="edit-phone" label="Phone" error={form.formState.errors.phone?.message}>
          <Input type="tel" {...form.register('phone')} />
        </Field>
        <Field id="edit-jobTitle" label="Job title" error={form.formState.errors.jobTitle?.message}>
          <Input {...form.register('jobTitle')} />
        </Field>
      </div>
      <Field
        id="edit-status"
        label="Account status"
        hint={
          isSelf ? 'You cannot suspend your own account.' : 'Suspending signs them out everywhere.'
        }
      >
        <Select {...form.register('status')}>
          <option value="ACTIVE">Active</option>
          {isSelf ? null : <option value="SUSPENDED">Suspended</option>}
        </Select>
      </Field>
      <div>
        <Button type="submit" loading={form.formState.isSubmitting}>
          Save details
        </Button>
      </div>
    </form>
  );
};

export const RolesForm = ({
  userId,
  roles,
  current,
}: {
  userId: string;
  roles: RoleOption[];
  current: string[];
}) => {
  const router = useRouter();
  const [value, setValue] = useState(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = value.slice().sort().join() !== current.slice().sort().join();
  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <InlineAlert tone="danger" title="Roles not changed">
          {error}
        </InlineAlert>
      ) : null}
      <RolePicker idPrefix="user-role" roles={roles} value={value} onChange={setValue} />
      <div>
        <Button
          loading={busy}
          disabled={!changed || value.length === 0}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await api.put(`/api/admin/users/${userId}/roles`, { roleKeys: value });
              toast.success('Roles updated');
              router.refresh();
            } catch (caught) {
              setError(toErrorMessage(caught));
            } finally {
              setBusy(false);
            }
          }}
        >
          Save roles
        </Button>
      </div>
    </div>
  );
};

export const SecurityActions = ({
  userId,
  locked,
  canReset,
  canRevoke,
  canUnlock,
}: {
  userId: string;
  locked: boolean;
  canReset: boolean;
  canRevoke: boolean;
  canUnlock: boolean;
}) => {
  const [password, setPassword] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-3">
      {password ? (
        <SecretReveal
          label="New temporary password"
          value={password}
          note="Shown once only. They are signed out everywhere and must choose a new password."
        />
      ) : null}
      <div className="flex flex-wrap gap-2">
        {canUnlock && locked ? (
          <ApiAction endpoint={`/api/admin/users/${userId}/unlock`} success="Sign-in unlocked">
            <Unlock aria-hidden size={16} strokeWidth={1.75} /> Unlock sign-in
          </ApiAction>
        ) : null}
        {canRevoke ? (
          <ApiAction
            endpoint={`/api/admin/users/${userId}/revoke-sessions`}
            success="Signed out of every device"
            confirm={{
              title: 'Sign out everywhere?',
              description: 'Every open session for this account ends now.',
              confirmLabel: 'Sign out everywhere',
              tone: 'primary',
            }}
          >
            <LogOut aria-hidden size={16} strokeWidth={1.75} /> Sign out everywhere
          </ApiAction>
        ) : null}
        {canReset ? (
          <ApiAction<{ temporaryPassword: string }>
            endpoint={`/api/admin/users/${userId}/reset-password`}
            success="Temporary password issued"
            onDone={(result) => setPassword(result.temporaryPassword)}
            confirm={{
              title: 'Reset this password?',
              description:
                'Their current password stops working at once and they are signed out everywhere.',
              confirmLabel: 'Reset password',
              tone: 'primary',
            }}
          >
            <KeyRound aria-hidden size={16} strokeWidth={1.75} /> Reset password
          </ApiAction>
        ) : null}
      </div>
    </div>
  );
};
