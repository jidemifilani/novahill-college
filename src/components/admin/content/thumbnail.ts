/** Optimised thumbnail URL for a picture (next/image's resizer). Usable on the server too. */
export const thumbnailUrl = (src: string, width = 384) =>
  `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=75`;
