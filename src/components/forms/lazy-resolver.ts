'use client';

import type { FieldValues, Resolver } from 'react-hook-form';
import type { ZodType } from 'zod';

/**
 * A React Hook Form resolver that loads Zod and the shared schema on first
 * use instead of in every form page's first download. Zod is the largest
 * library in the client bundle (about 45 KB gzip), and nothing needs it
 * until the person leaves a field or presses submit.
 *
 * The schema is still the same shared one the API uses (CLAUDE.md section 6),
 * so client and server validation cannot drift. `warm()` starts the download
 * early, for example when the form first receives focus.
 */
export const lazyResolver = <TInput extends FieldValues, TOutput extends FieldValues = TInput>(
  loadSchema: () => Promise<ZodType>,
): Resolver<TInput, unknown, TOutput> & { warm: () => void } => {
  let pending: Promise<Resolver<TInput, unknown, TOutput>> | null = null;

  const load = () => {
    pending ??= Promise.all([import('@hookform/resolvers/zod'), loadSchema()]).then(
      ([{ zodResolver }, schema]) =>
        zodResolver(schema as never) as unknown as Resolver<TInput, unknown, TOutput>,
    );
    return pending;
  };

  const resolver = (async (values, context, options) =>
    (await load())(values, context, options)) as Resolver<TInput, unknown, TOutput> & {
    warm: () => void;
  };
  resolver.warm = () => void load();
  return resolver;
};
