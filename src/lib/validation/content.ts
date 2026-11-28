import { z } from 'zod';

import { optionalText, requiredText } from './common';

/** Media library edits, shared by the staff form and the service. */
export const mediaUpdateSchema = z.object({
  altText: requiredText('a description of the picture', 200, 5),
  credit: optionalText(200),
});

export type MediaUpdateInput = z.input<typeof mediaUpdateSchema>;
