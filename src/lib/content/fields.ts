/**
 * The website editor's building blocks. Pages are described as plain data
 * (no Zod here), so the admin editor can render a form for any page and the
 * browser never downloads a validator it does not need. content/schema.ts
 * turns the same description into the Zod schema the server enforces.
 */

type Base = { label: string; hint?: string; optional?: boolean };

export type TextField = Base & { kind: 'text'; max: number };
export type TextareaField = Base & { kind: 'textarea'; max: number; rows?: number };
/** "builtin:<photo key>" or "media:<uuid>" (see content/image-ref.ts). */
export type ImageField = Base & { kind: 'image' };
/** A list of short lines, e.g. subjects. */
export type TagsField = Base & { kind: 'tags'; max: number; itemMax: number; itemLabel: string };

export type ScalarField = TextField | TextareaField | ImageField | TagsField;

export type ListField = Base & {
  kind: 'list';
  itemLabel: string;
  min: number;
  max: number;
  /** The field shown as each item's title in the editor. */
  titleField: string;
  fields: Record<string, ScalarField>;
};

export type FieldDef = ScalarField | ListField;

export type SectionDef = {
  title: string;
  description?: string;
  fields: Record<string, FieldDef>;
};

export type PageDef = {
  title: string;
  /** The public page it changes. */
  path: string;
  description: string;
  sections: Record<string, SectionDef>;
};

// ── Value types, inferred from a definition ────────────────────────────────

type ScalarValue<F> = F extends { kind: 'tags' } ? string[] : string;

export type FieldValue<F> = F extends { kind: 'list'; fields: infer I }
  ? Array<{ -readonly [K in keyof I]: ScalarValue<I[K]> }>
  : ScalarValue<F>;

export type SectionValue<S extends SectionDef> = {
  -readonly [K in keyof S['fields']]: FieldValue<S['fields'][K]>;
};

export type PageValue<P extends PageDef> = {
  -readonly [K in keyof P['sections']]: SectionValue<P['sections'][K]>;
};

// ── Builders (keep definitions short) ───────────────────────────────────────

export const text = (label: string, max: number, extra: Partial<Base> = {}): TextField => ({
  kind: 'text',
  label,
  max,
  ...extra,
});

export const textarea = (
  label: string,
  max: number,
  extra: Partial<Base> & { rows?: number } = {},
): TextareaField => ({ kind: 'textarea', label, max, ...extra });

export const image = (label: string, extra: Partial<Base> = {}): ImageField => ({
  kind: 'image',
  label,
  ...extra,
});

export const tags = (
  label: string,
  itemLabel: string,
  max: number,
  itemMax = 80,
  extra: Partial<Base> = {},
): TagsField => ({ kind: 'tags', label, itemLabel, max, itemMax, ...extra });

export const list = <F extends Record<string, ScalarField>>(
  label: string,
  config: {
    itemLabel: string;
    min: number;
    max: number;
    titleField: keyof F & string;
    fields: F;
    hint?: string;
  },
) => ({ kind: 'list' as const, label, ...config });

/** A slideshow: photos with captions, in order. */
export const slides = (label = 'Slideshow') =>
  list(label, {
    itemLabel: 'slide',
    min: 1,
    max: 8,
    titleField: 'caption',
    hint: 'Shown in this order. Use the arrow buttons to move a slide up or down.',
    fields: { image: image('Photo'), caption: text('Caption', 80) },
  });

/** Placeholders replaced with live school details when a page is shown. */
export const TOKENS = {
  school: 'the school name',
  short: 'the short name',
  motto: 'the motto',
  founded: 'the year founded',
  years: 'years since founding',
  students: 'number of students',
  session: 'admissions session, e.g. 2027/2028',
  waec: 'WAEC credit rate',
} as const;

export type TokenValues = Record<keyof typeof TOKENS, string>;

export const fillTokens = (value: string, tokens: TokenValues): string =>
  value.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in tokens ? tokens[name as keyof TokenValues] : match,
  );

/** Paragraphs from a textarea: blank lines separate them. */
export const paragraphsOf = (value: string): string[] =>
  value
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
