'use client';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { Pencil, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Controller, useForm, type FieldValues, useWatch } from 'react-hook-form';

import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Checkbox, Field, Input, Select, Switch } from '@/components/ui/form';
import { Dialog } from '@/components/ui/dialog';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import { CLASS_LEVEL_LABEL, CLASS_LEVELS, STREAM_LABEL, TERM_LABEL } from '@/lib/labels';
import { TERM_VALUES, STREAM_VALUES } from '@/lib/validation/values';
import type {
  ClassInput,
  ClassOutput,
  SessionInput,
  SessionOutput,
  SubjectInput,
  SubjectOutput,
  TermInput,
  TermOutput,
} from '@/lib/validation/admin';

/** Small dialog forms for the academic structure. All four feedback states, each. */

const useDialogSubmit = <T extends FieldValues>(
  setError: Parameters<typeof useFormFeedback<T>>[0],
  close: () => void,
  success: string,
) => {
  const router = useRouter();
  const { formError, bindAlert, onServerError, reset } = useFormFeedback<T>(setError);
  const submit = async (call: () => Promise<unknown>) => {
    reset();
    try {
      await call();
      toast.success(success);
      close();
      router.refresh();
    } catch (error) {
      onServerError(error);
    }
  };
  return { formError, bindAlert, submit };
};

const FormAlert = ({
  message,
  bindAlert,
}: {
  message: string | null;
  bindAlert: (element: HTMLDivElement | null) => void;
}) =>
  message ? (
    <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
      {message}
    </InlineAlert>
  ) : null;

const AddTrigger = ({ children }: { children: ReactNode }) => (
  <Button size="sm" variant="secondary">
    <Plus aria-hidden size={16} strokeWidth={1.75} /> {children}
  </Button>
);

export const SessionDialog = () => {
  const [open, setOpen] = useState(false);
  const form = useForm<SessionInput, unknown, SessionOutput>({
    resolver: lazyResolver(() =>
      import('@/lib/validation/admin').then((module) => module.sessionSchema),
    ),
    defaultValues: { name: '', startsOn: '', endsOn: '' },
  });
  const { formError, bindAlert, submit } = useDialogSubmit(
    form.setError,
    () => setOpen(false),
    'Session created',
  );
  const onSubmit = form.handleSubmit((values) =>
    submit(() => api.post('/api/admin/academics/sessions', values)),
  );
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="New academic session"
      trigger={<AddTrigger>New session</AddTrigger>}
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <FormAlert message={formError} bindAlert={bindAlert} />
        <Field
          id="session-name"
          label="Session"
          hint="For example 2027/2028"
          error={form.formState.errors.name?.message}
        >
          <Input {...form.register('name')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="session-start" label="Starts" error={form.formState.errors.startsOn?.message}>
            <Input type="date" {...form.register('startsOn')} />
          </Field>
          <Field id="session-end" label="Ends" error={form.formState.errors.endsOn?.message}>
            <Input type="date" {...form.register('endsOn')} />
          </Field>
        </div>
        <div className="flex justify-end">
          <Button type="submit" loading={form.formState.isSubmitting}>
            Create session
          </Button>
        </div>
      </form>
    </Dialog>
  );
};

export const TermDialog = ({ sessions }: { sessions: { id: string; name: string }[] }) => {
  const [open, setOpen] = useState(false);
  const form = useForm<TermInput, unknown, TermOutput>({
    resolver: lazyResolver(() =>
      import('@/lib/validation/admin').then((module) => module.termSchema),
    ),
    defaultValues: { sessionId: sessions[0]?.id ?? '', name: 'FIRST', startsOn: '', endsOn: '' },
  });
  const { formError, bindAlert, submit } = useDialogSubmit(
    form.setError,
    () => setOpen(false),
    'Term created',
  );
  const onSubmit = form.handleSubmit((values) =>
    submit(() => api.post('/api/admin/academics/terms', values)),
  );
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="New term"
      trigger={<AddTrigger>New term</AddTrigger>}
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <FormAlert message={formError} bindAlert={bindAlert} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="term-session" label="Session" error={form.formState.errors.sessionId?.message}>
            <Select {...form.register('sessionId')}>
              {sessions.map((session) => (
                <option key={session.id} value={session.id}>
                  {session.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="term-name" label="Term" error={form.formState.errors.name?.message}>
            <Select {...form.register('name')}>
              {TERM_VALUES.map((value) => (
                <option key={value} value={value}>
                  {TERM_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="term-start" label="Starts" error={form.formState.errors.startsOn?.message}>
            <Input type="date" {...form.register('startsOn')} />
          </Field>
          <Field id="term-end" label="Ends" error={form.formState.errors.endsOn?.message}>
            <Input type="date" {...form.register('endsOn')} />
          </Field>
        </div>
        <div className="flex justify-end">
          <Button type="submit" loading={form.formState.isSubmitting}>
            Create term
          </Button>
        </div>
      </form>
    </Dialog>
  );
};

export const ClassDialog = ({
  classId,
  defaults,
  teachers,
}: {
  classId?: string;
  defaults: ClassInput;
  teachers: { id: string; name: string }[];
}) => {
  const [open, setOpen] = useState(false);
  const form = useForm<ClassInput, unknown, ClassOutput>({
    resolver: lazyResolver(() =>
      import('@/lib/validation/admin').then((module) => module.classSchema),
    ),
    defaultValues: defaults,
  });
  const { formError, bindAlert, submit } = useDialogSubmit(
    form.setError,
    () => setOpen(false),
    classId ? 'Class updated' : 'Class created',
  );
  const level = useWatch({ control: form.control, name: 'level' });
  const senior = level.startsWith('SSS');
  const onSubmit = form.handleSubmit((values) =>
    submit(() =>
      classId
        ? api.patch(`/api/admin/academics/classes/${classId}`, values)
        : api.post('/api/admin/academics/classes', values),
    ),
  );
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={classId ? 'Edit class' : 'New class'}
      trigger={
        classId ? (
          <Button size="sm" variant="ghost">
            <Pencil aria-hidden size={16} strokeWidth={1.75} /> Edit
          </Button>
        ) : (
          <AddTrigger>New class</AddTrigger>
        )
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <FormAlert message={formError} bindAlert={bindAlert} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="class-level" label="Level" error={form.formState.errors.level?.message}>
            <Select {...form.register('level')}>
              {CLASS_LEVELS.map((value) => (
                <option key={value} value={value}>
                  {CLASS_LEVEL_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            id="class-arm"
            label="Arm"
            hint="For example Gold"
            error={form.formState.errors.arm?.message}
          >
            <Input {...form.register('arm')} />
          </Field>
          <Field
            id="class-stream"
            label="Stream"
            hint={senior ? undefined : 'Junior classes are always General'}
            error={form.formState.errors.stream?.message}
          >
            <Select {...form.register('stream')}>
              {(senior
                ? STREAM_VALUES.filter((value) => value !== 'GENERAL')
                : (['GENERAL'] as const)
              ).map((value) => (
                <option key={value} value={value}>
                  {STREAM_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            id="class-capacity"
            label="Capacity"
            error={form.formState.errors.capacity?.message}
          >
            <Input
              type="number"
              min={5}
              max={80}
              {...form.register('capacity', { valueAsNumber: true })}
            />
          </Field>
        </div>
        <Field
          id="class-teacher"
          label="Form teacher"
          error={form.formState.errors.formTeacherId?.message}
        >
          <Select {...form.register('formTeacherId')}>
            <option value="">Not assigned</option>
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {teacher.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex justify-end">
          <Button type="submit" loading={form.formState.isSubmitting}>
            {classId ? 'Save' : 'Create class'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
};

export const SubjectDialog = ({
  subjectId,
  defaults,
}: {
  subjectId?: string;
  defaults: SubjectInput;
}) => {
  const [open, setOpen] = useState(false);
  const form = useForm<SubjectInput, unknown, SubjectOutput>({
    resolver: lazyResolver(() =>
      import('@/lib/validation/admin').then((module) => module.subjectSchema),
    ),
    defaultValues: defaults,
  });
  const { formError, bindAlert, submit } = useDialogSubmit(
    form.setError,
    () => setOpen(false),
    subjectId ? 'Subject updated' : 'Subject created',
  );
  const onSubmit = form.handleSubmit((values) =>
    submit(() =>
      subjectId
        ? api.patch(`/api/admin/academics/subjects/${subjectId}`, values)
        : api.post('/api/admin/academics/subjects', values),
    ),
  );
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={subjectId ? 'Edit subject' : 'New subject'}
      trigger={
        subjectId ? (
          <Button size="sm" variant="ghost">
            <Pencil aria-hidden size={16} strokeWidth={1.75} /> Edit
          </Button>
        ) : (
          <AddTrigger>New subject</AddTrigger>
        )
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <FormAlert message={formError} bindAlert={bindAlert} />
        <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
          <Field id="subject-code" label="Code" error={form.formState.errors.code?.message}>
            <Input {...form.register('code')} />
          </Field>
          <Field id="subject-name" label="Name" error={form.formState.errors.name?.message}>
            <Input {...form.register('name')} />
          </Field>
        </div>
        <Controller
          control={form.control}
          name="levels"
          render={({ field, fieldState }) => (
            <fieldset className="flex flex-col gap-2">
              <legend className="text-fg mb-1 text-sm font-medium">Taught in</legend>
              <div className="grid grid-cols-3 gap-2">
                {CLASS_LEVELS.map((level) => (
                  <Checkbox
                    key={level}
                    id={`subject-level-${level}`}
                    label={CLASS_LEVEL_LABEL[level]}
                    checked={(field.value ?? []).includes(level)}
                    onCheckedChange={(checked) =>
                      field.onChange(
                        checked
                          ? [...(field.value ?? []), level]
                          : (field.value ?? []).filter((value) => value !== level),
                      )
                    }
                  />
                ))}
              </div>
              {fieldState.error ? (
                <p className="text-danger text-sm">{fieldState.error.message}</p>
              ) : null}
            </fieldset>
          )}
        />
        <Controller
          control={form.control}
          name="streams"
          render={({ field }) => (
            <fieldset className="flex flex-col gap-2">
              <legend className="text-fg mb-1 text-sm font-medium">
                Senior streams (leave all unticked for every stream)
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {STREAM_VALUES.filter((value) => value !== 'GENERAL').map((stream) => (
                  <Checkbox
                    key={stream}
                    id={`subject-stream-${stream}`}
                    label={STREAM_LABEL[stream]}
                    checked={(field.value ?? []).includes(stream)}
                    onCheckedChange={(checked) =>
                      field.onChange(
                        checked
                          ? [...(field.value ?? []), stream]
                          : (field.value ?? []).filter((value) => value !== stream),
                      )
                    }
                  />
                ))}
              </div>
            </fieldset>
          )}
        />
        <Controller
          control={form.control}
          name="isCore"
          render={({ field }) => (
            <Switch
              id="subject-core"
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
              label="Core subject"
              description="Every student in these levels takes it."
            />
          )}
        />
        <div className="flex justify-end">
          <Button type="submit" loading={form.formState.isSubmitting}>
            {subjectId ? 'Save' : 'Create subject'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
};

export const AssignmentForm = ({
  teachers,
  classes,
  subjects,
}: {
  teachers: { id: string; name: string }[];
  classes: { id: string; name: string; level: string; stream: string }[];
  subjects: { id: string; name: string; levels: string[]; streams: string[] }[];
}) => {
  const router = useRouter();
  const [values, setValues] = useState({
    userId: teachers[0]?.id ?? '',
    classId: classes[0]?.id ?? '',
    subjectId: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectedClass = classes.find((item) => item.id === values.classId);
  const offered = subjects.filter(
    (subject) =>
      selectedClass &&
      subject.levels.includes(selectedClass.level) &&
      (subject.streams.length === 0 || subject.streams.includes(selectedClass.stream)),
  );

  return (
    <form
      className="grid items-end gap-3 md:grid-cols-[1fr_1fr_1fr_auto]"
      onSubmit={async (event) => {
        event.preventDefault();
        // Completeness only; the server validates ids and the class-subject fit.
        if (!values.userId || !values.classId || !values.subjectId) {
          setError('Choose a teacher, a class and a subject.');
          return;
        }
        setBusy(true);
        setError(null);
        try {
          await api.post('/api/admin/academics/assignments', values);
          toast.success('Teacher assigned');
          setValues((current) => ({ ...current, subjectId: '' }));
          router.refresh();
        } catch (caught) {
          setError(caught instanceof Error ? caught.message : 'Not saved. Please try again.');
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field id="assign-teacher" label="Teacher">
        <Select
          value={values.userId}
          onChange={(event) => setValues({ ...values, userId: event.target.value })}
        >
          {teachers.map((teacher) => (
            <option key={teacher.id} value={teacher.id}>
              {teacher.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="assign-class" label="Class">
        <Select
          value={values.classId}
          onChange={(event) => setValues({ ...values, classId: event.target.value, subjectId: '' })}
        >
          {classes.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="assign-subject" label="Subject">
        <Select
          value={values.subjectId}
          onChange={(event) => setValues({ ...values, subjectId: event.target.value })}
        >
          <option value="">Choose…</option>
          {offered.map((subject) => (
            <option key={subject.id} value={subject.id}>
              {subject.name}
            </option>
          ))}
        </Select>
      </Field>
      <Button type="submit" loading={busy}>
        Assign
      </Button>
      {error ? (
        <InlineAlert tone="danger" title="Not assigned" className="md:col-span-4">
          {error}
        </InlineAlert>
      ) : null}
    </form>
  );
};
