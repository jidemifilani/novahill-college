import type { z } from 'zod';

import { ValidationError } from './errors';

/**
 * Parses untrusted input against a shared schema. Failures become a 422 with
 * one entry per field, which the forms map back onto their inputs. Services
 * call this on the raw request body, exactly once, so transformed values are
 * never parsed a second time.
 */
export const parseWith = <TSchema extends z.ZodType>(
  schema: TSchema,
  input: unknown,
): z.output<TSchema> => {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((issue) => ({
        path: issue.path.map(String).join('.') || 'form',
        message: issue.message,
      })),
    );
  }
  return result.data;
};
