import type { PageDef } from './fields';

/**
 * Every place on a page that holds a picture, found by walking the page's
 * definition next to its content. This is what the Site pictures board shows.
 */

export type PictureSlot = {
  /** Where it is in the page's content, e.g. "hero.slides.2.image". */
  path: string;
  /** For people: "Slideshow, slide 3: Cultural day". */
  label: string;
  section: string;
  ref: string;
  optional: boolean;
};

export const pictureSlots = (
  definition: PageDef,
  content: Record<string, unknown>,
): PictureSlot[] =>
  Object.entries(definition.sections).flatMap(([sectionKey, section]) => {
    const values = (content[sectionKey] ?? {}) as Record<string, unknown>;
    return Object.entries(section.fields).flatMap(([fieldKey, field]): PictureSlot[] => {
      if (field.kind === 'image') {
        return [
          {
            path: `${sectionKey}.${fieldKey}`,
            label: field.label,
            section: section.title,
            ref: String(values[fieldKey] ?? ''),
            optional: Boolean(field.optional),
          },
        ];
      }
      if (field.kind !== 'list') return [];
      const images = Object.entries(field.fields).filter(([, inner]) => inner.kind === 'image');
      const items = (values[fieldKey] ?? []) as Record<string, unknown>[];
      return items.flatMap((item, index) =>
        images.map(([key, inner]) => {
          const title = String(item[field.titleField] ?? '').trim();
          return {
            path: `${sectionKey}.${fieldKey}.${index}.${key}`,
            label: `${field.label}, ${field.itemLabel} ${index + 1}${title ? `: ${title}` : ''}`,
            section: section.title,
            ref: String(item[key] ?? ''),
            optional: Boolean(inner.optional),
          };
        }),
      );
    });
  });
