import { z } from 'zod';

import type { FieldDef, PageDef, ScalarField, SectionDef } from './fields';
import { parseImageRef } from './image-ref';
import { CONTENT_PAGES, type ContentPageKey } from './pages';

/**
 * Builds the Zod schema for an editable page from its definition, so the
 * editor form and the server enforce exactly the same rules (CLAUDE.md:
 * shared client/server validation). The editor loads this lazily.
 */

const lowerFirst = (label: string) => label.charAt(0).toLowerCase() + label.slice(1);

const scalar = (field: ScalarField): z.ZodType => {
  switch (field.kind) {
    case 'text':
    case 'textarea': {
      const base = z.string().trim().max(field.max, `Keep it to ${field.max} characters or fewer.`);
      return field.optional ? base : base.min(1, `Enter the ${lowerFirst(field.label)}.`);
    }
    case 'image':
      return z
        .string()
        .refine(
          (value) => (field.optional && value === '') || parseImageRef(value) !== null,
          field.optional ? 'Choose a photo or leave it empty.' : 'Choose a photo.',
        );
    case 'tags':
      return z
        .array(
          z
            .string()
            .trim()
            .min(1, 'Fill in this line or remove it.')
            .max(field.itemMax, `Keep each ${field.itemLabel} to ${field.itemMax} characters.`),
        )
        .max(field.max, `Up to ${field.max} ${field.itemLabel}s.`);
  }
};

const fieldSchema = (field: FieldDef): z.ZodType => {
  if (field.kind !== 'list') return scalar(field);
  const item = z.object(
    Object.fromEntries(Object.entries(field.fields).map(([key, inner]) => [key, scalar(inner)])),
  );
  return z
    .array(item)
    .min(field.min, `Add at least ${field.min} ${field.itemLabel}${field.min === 1 ? '' : 's'}.`)
    .max(field.max, `Up to ${field.max} ${field.itemLabel}s.`);
};

const sectionSchema = (section: SectionDef) =>
  z.object(
    Object.fromEntries(
      Object.entries(section.fields).map(([key, field]) => [key, fieldSchema(field)]),
    ),
  );

export const buildPageSchema = (page: PageDef) =>
  z.object(
    Object.fromEntries(
      Object.entries(page.sections).map(([key, section]) => [key, sectionSchema(section)]),
    ),
  );

const cache = new Map<ContentPageKey, ReturnType<typeof buildPageSchema>>();

export const pageSchema = (key: ContentPageKey) => {
  let schema = cache.get(key);
  if (!schema) {
    schema = buildPageSchema(CONTENT_PAGES[key]);
    cache.set(key, schema);
  }
  return schema;
};

/** One section on its own: used to keep valid sections when another is broken. */
export const sectionSchemaFor = (key: ContentPageKey, section: string) => {
  const definition = (CONTENT_PAGES[key].sections as Record<string, SectionDef>)[section];
  return definition ? sectionSchema(definition) : null;
};
