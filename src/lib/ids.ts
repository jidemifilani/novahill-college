const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Route params are untrusted strings; reject anything that is not a UUID before querying. */
export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && UUID.test(value);
