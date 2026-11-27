/**
 * Low-data mode (recommendation 45). It turns on when the phone sends
 * `Save-Data: on`, or when the visitor flips the switch in the footer. An
 * explicit "off" in the cookie wins over the header, so a family that has
 * plenty of data left is not stuck with smaller photos.
 */

export const LITE_COOKIE = 'nhc-lite';

export const isLite = (cookieValue: string | undefined, saveDataHeader: string | null): boolean =>
  cookieValue === '1' || (cookieValue !== '0' && saveDataHeader?.toLowerCase() === 'on');

/** next/image quality: 75 normally, 50 when saving data. Both are listed in next.config. */
export const imageQuality = (lite: boolean): number => (lite ? 50 : 75);
