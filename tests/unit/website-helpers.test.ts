import { describe, expect, it } from 'vitest';

import { analyticsConfig, DEFAULT_PLAUSIBLE_SRC } from '@/lib/analytics-config';
import { APP_ICON_VARIANTS, appIconSvg, isAppIconVariant } from '@/lib/app-icon';
import { imageQuality, isLite } from '@/lib/low-data';
import { youtubeId } from '@/lib/youtube';

describe('youtubeId', () => {
  it('reads the id from every common link shape', () => {
    expect(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://m.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('rejects anything that is not a YouTube https link', () => {
    expect(youtubeId('')).toBeNull();
    expect(youtubeId('http://youtu.be/dQw4w9WgXcQ')).toBeNull();
    expect(youtubeId('https://evil.example/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(youtubeId('https://www.youtube.com/watch?v=<script>')).toBeNull();
    expect(youtubeId('not a url')).toBeNull();
  });
});

describe('low-data mode', () => {
  it('follows Save-Data unless the visitor chose otherwise', () => {
    expect(isLite(undefined, 'on')).toBe(true);
    expect(isLite(undefined, null)).toBe(false);
    expect(isLite('1', null)).toBe(true);
    expect(isLite('0', 'on')).toBe(false);
    expect(imageQuality(true)).toBeLessThan(imageQuality(false));
  });
});

describe('analytics config', () => {
  it('is off without a domain and only accepts https scripts', () => {
    expect(analyticsConfig(undefined, undefined)).toBeNull();
    expect(analyticsConfig('school.example', 'http://stats.example/js/script.js')).toBeNull();
    expect(analyticsConfig('school.example', undefined)).toEqual({
      domain: 'school.example',
      src: DEFAULT_PLAUSIBLE_SRC,
      origin: 'https://plausible.io',
    });
    expect(
      analyticsConfig('school.example', 'https://stats.school.example/js/script.manual.js')?.origin,
    ).toBe('https://stats.school.example');
  });
});

describe('app icons', () => {
  it('draws every listed size and refuses unknown ones', () => {
    for (const variant of Object.keys(APP_ICON_VARIANTS)) {
      expect(isAppIconVariant(variant)).toBe(true);
      if (isAppIconVariant(variant)) {
        const colours = { background: '#111', shield: '#222', line: '#333', mark: '#444' };
        const svg = appIconSvg(variant, colours);
        expect(svg).toContain(`width="${APP_ICON_VARIANTS[variant].size}"`);
        for (const colour of Object.values(colours)) expect(svg).toContain(colour);
      }
    }
    expect(isAppIconVariant('constructor')).toBe(false);
    expect(isAppIconVariant('9999')).toBe(false);
  });
});
