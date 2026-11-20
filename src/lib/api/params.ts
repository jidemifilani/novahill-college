import { isUuid } from '../ids';

import { NotFoundError } from './errors';

/** Route ids are untrusted: anything that is not a UUID is simply "not found". */
export const idParam = (params: { id: string }, resource = 'Record'): string => {
  if (!isUuid(params.id)) throw new NotFoundError(resource);
  return params.id;
};
