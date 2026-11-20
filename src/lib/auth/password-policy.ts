/**
 * Password rules with no server-only dependencies, so the API (to enforce) and
 * the forms (to show a live checklist) can never disagree.
 */

export const DEFAULT_PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 200;

const BANNED_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'passw0rd123',
  'qwertyuiop',
  'administrator',
  'letmein1234',
  '1234567890',
  '123456789012',
  'iloveyou123',
  'welcome123',
  'changeme123',
  'novahill123',
]);

export type PasswordRequirement = { id: string; label: string; met: boolean };

export const evaluatePassword = (
  password: string,
  minLength = DEFAULT_PASSWORD_MIN_LENGTH,
  personal: readonly (string | undefined)[] = [],
): PasswordRequirement[] => {
  const lowered = password.toLowerCase();
  // Each name-like piece counts on its own: "k.adeyemi@school" must also
  // rule out "adeyemi", and "Mary-Jane" rules out "mary" and "jane".
  const personalParts = personal
    .filter((value): value is string => typeof value === 'string')
    .flatMap((value) => (value.split('@')[0] ?? '').toLowerCase().split(/[^\p{L}\p{N}]+/u))
    .filter((part) => part.length >= 3);

  return [
    {
      id: 'length',
      label: `At least ${minLength} characters`,
      met: password.length >= minLength && password.length <= PASSWORD_MAX_LENGTH,
    },
    { id: 'letter', label: 'A letter', met: /[A-Za-z]/.test(password) },
    { id: 'digit', label: 'A number', met: /\d/.test(password) },
    {
      id: 'uncommon',
      label: 'Not a commonly used password',
      met: password.length > 0 && !BANNED_PASSWORDS.has(lowered) && !/^(.)\1+$/.test(password),
    },
    {
      id: 'impersonal',
      label: 'Does not contain your name or ID',
      met: password.length > 0 && !personalParts.some((part) => lowered.includes(part)),
    },
  ];
};

/** Unmet requirements as messages. Empty means acceptable. */
export const checkPasswordPolicy = (
  password: string,
  minLength = DEFAULT_PASSWORD_MIN_LENGTH,
  personal: readonly (string | undefined)[] = [],
): string[] =>
  evaluatePassword(password, minLength, personal)
    .filter((requirement) => !requirement.met)
    .map((requirement) => requirement.label);
