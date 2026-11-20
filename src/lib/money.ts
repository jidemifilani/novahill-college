/**
 * Naira formatting. Amounts are stored as integer kobo (100 kobo = N1) so no
 * float arithmetic ever touches money. Inter renders the Naira sign (U+20A6).
 */

export const formatNaira = (kobo: number): string =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: kobo % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(kobo / 100);

/** Parses a naira amount typed by a person ("85,000" or "85000.50") to kobo. */
export const nairaToKobo = (input: string | number): number | null => {
  const text = typeof input === 'number' ? String(input) : input.replace(/[,\s₦]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const [whole = '0', fraction = ''] = text.split('.');
  return Number.parseInt(whole, 10) * 100 + Number.parseInt(fraction.padEnd(2, '0') || '0', 10);
};
