'use client';

import { ArrowDown, ArrowUp, ExternalLink, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  Controller,
  get,
  useFieldArray,
  useForm,
  type Control,
  type FieldErrors,
  type FieldValues,
  type UseFormRegister,
} from 'react-hook-form';

import { lazyResolver } from '@/components/forms/lazy-resolver';
import { useFormFeedback } from '@/components/forms/use-form-feedback';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { ErrorSummary, Field, Input, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import type { FieldDef, ListField, PageDef, ScalarField, TagsField } from '@/lib/content/fields';
import type { ContentPageKey } from '@/lib/content/pages';

import { ImagePickerField } from './image-picker';
import type { LibraryImage } from './media-uploader';

type Values = Record<string, unknown>;

const fieldId = (path: string) => `content-${path.replaceAll('.', '-')}`;
const errorAt = (errors: FieldErrors, path: string): string | undefined => {
  const direct = get(errors, path) as { message?: unknown } | undefined;
  const root = get(errors, `${path}.root`) as { message?: unknown } | undefined;
  const message = direct?.message ?? root?.message;
  return typeof message === 'string' ? message : undefined;
};

const blankFor = (fields: Record<string, ScalarField>) =>
  Object.fromEntries(
    Object.entries(fields).map(([key, field]) => [key, field.kind === 'tags' ? [] : '']),
  );

type Shared = {
  control: Control<FieldValues>;
  register: UseFormRegister<FieldValues>;
  errors: FieldErrors;
  library: LibraryImage[];
  setLibrary: (images: LibraryImage[]) => void;
};

/** A list of short lines (subjects, things to bring). */
const TagsControl = ({
  path,
  field,
  shared,
}: {
  path: string;
  field: TagsField;
  shared: Shared;
}) => (
  <Controller
    control={shared.control}
    name={path}
    render={({ field: control }) => {
      const items = (control.value as string[] | undefined) ?? [];
      const update = (next: string[]) => control.onChange(next);
      return (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-fg mb-1 text-sm font-medium">{field.label}</legend>
          {field.hint ? <p className="text-subtle text-sm">{field.hint}</p> : null}
          <ol className="flex flex-col gap-2">
            {items.map((item, index) => {
              const id = fieldId(`${path}.${index}`);
              const error = errorAt(shared.errors, `${path}.${index}`);
              return (
                <li key={index} className="flex flex-col gap-1">
                  <div className="flex items-center gap-1.5">
                    <label htmlFor={id} className="sr-only">
                      {`${field.itemLabel} ${index + 1}`}
                    </label>
                    <Input
                      id={id}
                      value={item}
                      maxLength={field.itemMax}
                      aria-invalid={Boolean(error) || undefined}
                      onChange={(event) =>
                        update(
                          items.map((value, at) => (at === index ? event.target.value : value)),
                        )
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Move ${field.itemLabel} ${index + 1} up`}
                      disabled={index === 0}
                      onClick={() => {
                        const next = [...items];
                        [next[index - 1], next[index]] = [next[index] ?? '', next[index - 1] ?? ''];
                        update(next);
                      }}
                    >
                      <ArrowUp aria-hidden size={16} strokeWidth={1.75} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${field.itemLabel} ${index + 1}`}
                      onClick={() => update(items.filter((_, at) => at !== index))}
                    >
                      <Trash2 aria-hidden size={16} strokeWidth={1.75} />
                    </Button>
                  </div>
                  {error ? <p className="text-danger text-sm font-medium">{error}</p> : null}
                </li>
              );
            })}
          </ol>
          <div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={items.length >= field.max}
              onClick={() => update([...items, ''])}
            >
              <Plus aria-hidden size={16} strokeWidth={1.75} /> Add {field.itemLabel}
            </Button>
          </div>
          {errorAt(shared.errors, path) ? (
            <p className="text-danger text-sm font-medium">{errorAt(shared.errors, path)}</p>
          ) : null}
        </fieldset>
      );
    }}
  />
);

const ScalarControl = ({
  path,
  field,
  shared,
}: {
  path: string;
  field: ScalarField;
  shared: Shared;
}) => {
  const id = fieldId(path);
  const error = errorAt(shared.errors, path);
  if (field.kind === 'tags') return <TagsControl path={path} field={field} shared={shared} />;
  if (field.kind === 'image') {
    return (
      <Controller
        control={shared.control}
        name={path}
        render={({ field: control }) => (
          <ImagePickerField
            id={id}
            label={field.label}
            hint={field.hint}
            optional={field.optional}
            value={(control.value as string | undefined) ?? ''}
            onChange={control.onChange}
            error={error}
            library={shared.library}
            onLibraryChange={shared.setLibrary}
          />
        )}
      />
    );
  }
  return (
    <Field id={id} label={field.label} hint={field.hint} required={!field.optional} error={error}>
      {field.kind === 'textarea' ? (
        <Textarea rows={field.rows ?? 3} maxLength={field.max} {...shared.register(path)} />
      ) : (
        <Input maxLength={field.max} {...shared.register(path)} />
      )}
    </Field>
  );
};

/** Repeatable items: slides, FAQ entries, people… */
const ListControl = ({
  path,
  field,
  shared,
}: {
  path: string;
  field: ListField;
  shared: Shared;
}) => {
  const { fields, append, remove, move } = useFieldArray({ control: shared.control, name: path });
  const listError = errorAt(shared.errors, path);
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-fg mb-1 font-semibold">{field.label}</legend>
      {field.hint ? <p className="text-subtle text-sm">{field.hint}</p> : null}
      {fields.length === 0 ? (
        <p className="text-muted text-sm">None yet. Add the first {field.itemLabel} below.</p>
      ) : null}
      <ol className="flex flex-col gap-3">
        {fields.map((item, index) => {
          const title = String((item as Record<string, unknown>)[field.titleField] ?? '').trim();
          return (
            <li key={item.id} className="border-line rounded-lg border p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-fg text-sm font-semibold">
                  {field.itemLabel.charAt(0).toUpperCase() + field.itemLabel.slice(1)} {index + 1}
                  {title ? (
                    <span className="text-muted font-normal">: {title.slice(0, 60)}</span>
                  ) : null}
                </p>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Move ${field.itemLabel} ${index + 1} up`}
                    disabled={index === 0}
                    onClick={() => move(index, index - 1)}
                  >
                    <ArrowUp aria-hidden size={16} strokeWidth={1.75} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Move ${field.itemLabel} ${index + 1} down`}
                    disabled={index === fields.length - 1}
                    onClick={() => move(index, index + 1)}
                  >
                    <ArrowDown aria-hidden size={16} strokeWidth={1.75} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${field.itemLabel} ${index + 1}`}
                    disabled={fields.length <= field.min}
                    onClick={() => remove(index)}
                  >
                    <Trash2 aria-hidden size={16} strokeWidth={1.75} />
                  </Button>
                </div>
              </div>
              <div className="flex flex-col gap-4">
                {Object.entries(field.fields).map(([key, inner]) => (
                  <ScalarControl
                    key={key}
                    path={`${path}.${index}.${key}`}
                    field={inner}
                    shared={shared}
                  />
                ))}
              </div>
            </li>
          );
        })}
      </ol>
      <div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={fields.length >= field.max}
          onClick={() => append(blankFor(field.fields))}
        >
          <Plus aria-hidden size={16} strokeWidth={1.75} /> Add {field.itemLabel}
        </Button>
      </div>
      {listError ? <p className="text-danger text-sm font-medium">{listError}</p> : null}
    </fieldset>
  );
};

const FieldControl = ({
  path,
  field,
  shared,
}: {
  path: string;
  field: FieldDef;
  shared: Shared;
}) =>
  field.kind === 'list' ? (
    <ListControl path={path} field={field} shared={shared} />
  ) : (
    <ScalarControl path={path} field={field} shared={shared} />
  );

/**
 * The website editor for one page, generated from its definition. Every
 * field is validated in the browser and again on the server with the same
 * schema; errors are listed in a summary that links to each field.
 */
export const ContentEditor = ({
  pageKey,
  definition,
  initial,
  defaults,
  library: initialLibrary,
}: {
  pageKey: ContentPageKey;
  definition: PageDef;
  initial: Values;
  defaults: Values;
  library: LibraryImage[];
}) => {
  const router = useRouter();
  const [library, setLibrary] = useState(initialLibrary);
  const form = useForm<FieldValues>({
    shouldFocusError: false,
    resolver: lazyResolver(() =>
      import('@/lib/content/schema').then((module) => module.pageSchema(pageKey)),
    ),
    defaultValues: initial,
    mode: 'onBlur',
  });
  const { formState } = form;
  const { summary, formError, bindSummary, bindAlert, onInvalid, onServerError, reset } =
    useFormFeedback(form.setError);

  // Leaving with unsaved changes asks first.
  useEffect(() => {
    if (!formState.isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [formState.isDirty]);

  const onSubmit = form.handleSubmit(async (values) => {
    reset();
    try {
      const result = await api.put<{ changed: string[] }>(`/api/admin/content/${pageKey}`, values);
      toast.success(
        result.changed.length ? `${definition.title} saved` : 'Saved. Nothing had changed.',
        { description: 'Visitors see the changes straight away.' },
      );
      form.reset(values);
      router.refresh();
    } catch (error) {
      onServerError(error);
    }
  }, onInvalid);

  const shared: Shared = {
    control: form.control,
    register: form.register,
    errors: formState.errors,
    library,
    setLibrary,
  };

  return (
    <form noValidate onSubmit={onSubmit} className="flex max-w-4xl flex-col gap-6">
      <ErrorSummary ref={bindSummary} errors={summary} idFor={fieldId} />
      {formError ? (
        <InlineAlert ref={bindAlert} tone="danger" title="Not saved">
          {formError}
        </InlineAlert>
      ) : null}

      {Object.entries(definition.sections).map(([sectionKey, section]) => (
        <Card
          key={sectionKey}
          as="section"
          aria-labelledby={`section-${sectionKey}`}
          className="flex flex-col gap-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 id={`section-${sectionKey}`} className="text-fg text-lg font-semibold">
                {section.title}
              </h2>
              {section.description ? (
                <p className="text-muted text-sm">{section.description}</p>
              ) : null}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                form.reset(
                  { ...form.getValues(), [sectionKey]: structuredClone(defaults[sectionKey]) },
                  { keepDefaultValues: true },
                );
                toast.success(`${section.title}: original text back. Save to keep it.`);
              }}
            >
              <RotateCcw aria-hidden size={16} strokeWidth={1.75} /> Reset to original
            </Button>
          </div>
          {Object.entries(section.fields).map(([fieldKey, field]) => (
            <FieldControl
              key={fieldKey}
              path={`${sectionKey}.${fieldKey}`}
              field={field}
              shared={shared}
            />
          ))}
        </Card>
      ))}

      <div className="bg-canvas border-line sticky bottom-0 z-10 -mx-1 shadow-depth flex flex-wrap items-center gap-3 rounded-t-lg border-t px-1 py-3">
        <Button type="submit" loading={formState.isSubmitting}>
          Save {definition.title.toLowerCase()}
        </Button>
        <a
          href={definition.path}
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent-text inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline"
        >
          View the page <ExternalLink aria-hidden size={16} strokeWidth={1.75} />
        </a>
        <p className="text-muted text-sm" aria-live="polite">
          {formState.isDirty ? 'Unsaved changes' : 'All changes saved'}
        </p>
      </div>
    </form>
  );
};
