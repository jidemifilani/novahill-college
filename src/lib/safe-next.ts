/**
 * Validates a post-login redirect. Only same-site relative paths inside the
 * expected area are honoured, so `?next=` can never become an open redirect.
 */
const BACKSLASH = String.fromCharCode(92);

export const safeNext = (value: unknown, area: '/admin' | '/portal' | '/parent'): string => {
  if (typeof value !== 'string') return area;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes(BACKSLASH)) return area;
  if (value !== area && !value.startsWith(`${area}/`) && !value.startsWith(`${area}?`)) return area;
  return value.slice(0, 500);
};
