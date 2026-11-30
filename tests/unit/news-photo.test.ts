import { describe, expect, it } from 'vitest';

import { PHOTO_CREDITS } from '@/content/photo-credits';
import { autoNewsPhoto } from '@/lib/news-photo';

const pick = (title: string, category = 'COMMUNITY', slug = 'story') =>
  autoNewsPhoto({ title, category, slug });

describe('autoNewsPhoto', () => {
  it('matches every sample story to a photo of its subject', () => {
    expect(
      pick('Class of 2026: 96% earn five credits including English and Mathematics', 'ACADEMICS'),
    ).toBe('exam-writing');
    // Robotics, not "gold" (a prize).
    expect(pick('Robotics club takes gold at the Lagos State STEM Challenge', 'ACADEMICS')).toBe(
      'robotics-rover',
    );
    expect(pick('Inter-house sports 2026: dates, venue and what to bring', 'SPORTS')).toMatch(
      /^sports-/,
    );
    // Laboratories, not "new session" (admissions).
    expect(['lab-science', 'lab-practical']).toContain(
      pick('Three new science laboratories open for the new session'),
    );
    expect(pick('Cultural Day celebrates the languages and food of Nigeria', 'ARTS')).toMatch(
      /^culture-/,
    );
    expect(pick('Admissions are open for the 2027/2028 session', 'ANNOUNCEMENT')).toBe(
      'class-seated',
    );
    expect(pick('Debate team reaches the state semi-finals')).toBe('debate-session');
  });

  it('falls back to the category, and always returns a real photo', () => {
    expect(pick('A note from the bursary', 'SPORTS')).toMatch(/^sports-/);
    expect(['class-seated', 'campus-field']).toContain(pick('Term begins', 'ANNOUNCEMENT'));
    expect(pick('Hello', 'SOMETHING_NEW')).toBeTruthy();
    for (const title of ['x', 'Robotics', 'Sports day', 'Library week', 'Exam timetable']) {
      expect(Object.hasOwn(PHOTO_CREDITS, pick(title))).toBe(true);
    }
  });

  it('gives a story the same photo every time', () => {
    const a = pick('Inter-house sports 2026', 'SPORTS', 'inter-house-sports-2026');
    const b = pick('Inter-house sports 2026', 'SPORTS', 'inter-house-sports-2026');
    expect(a).toBe(b);
  });
});
