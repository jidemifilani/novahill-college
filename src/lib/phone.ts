/**
 * Nigerian phone numbers in E.164 (+234...), the form WhatsApp and SMS
 * gateways need. Accepts 0803 123 4567, 234 803..., +234 (0) 803... and
 * international numbers that already start with +. Returns null for anything
 * that cannot be a real number, so a typo never becomes a stranger's phone.
 */
export const toE164 = (input: string | null | undefined): string | null => {
  if (!input) return null;
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) {
    // +234 (0) 803... : drop the trunk zero people often keep.
    const fixed = digits.startsWith('2340') ? `234${digits.slice(4)}` : digits;
    return fixed.length >= 10 && fixed.length <= 15 ? `+${fixed}` : null;
  }
  if (digits.startsWith('234') && digits.length === 13) return `+${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `+234${digits.slice(1)}`;
  if (digits.length === 10 && /^[789]/.test(digits)) return `+234${digits}`;
  return null;
};

/** For staff lists: +234 803 ••• 4567. */
export const maskPhone = (e164: string): string =>
  e164.length > 8 ? `${e164.slice(0, 7)} ••• ${e164.slice(-4)}` : e164;

export const maskEmail = (email: string): string => {
  const [name = '', domain = ''] = email.split('@');
  return `${name.slice(0, 2)}${'•'.repeat(Math.max(1, name.length - 2))}@${domain}`;
};
