import type { PhotoKey } from '@/content/photo-credits';

/**
 * A photo for a news story that has no cover of its own: the first topic whose
 * words appear in the headline wins, then the story's category. Within a topic
 * the photo is picked by the story's slug, so the same story always gets the
 * same photo and neighbouring stories on the same topic usually differ.
 *
 * Order matters: "Robotics club takes gold" is about robotics, not a prize,
 * and "Three new science laboratories open for the new session" is about the
 * laboratories, not admissions.
 *
 * Only photos that suit a secondary school are listed: none with a watermark,
 * university candidates or primary-age children close up, though the gallery
 * and the editor's picker may still offer those.
 */

type Category = 'ACADEMICS' | 'SPORTS' | 'ARTS' | 'COMMUNITY' | 'ANNOUNCEMENT';

const TOPICS: { words: RegExp; photos: PhotoKey[] }[] = [
  {
    words: /\b(robot\w*|stem|engineer\w*|inventions?|coding|technolog\w*|programming)\b/,
    photos: ['robotics-rover'],
  },
  {
    words: /\b(ict|computers?|computing|digital|laptops?)\b/,
    photos: ['ict-laptops'],
  },
  {
    words:
      /\b(lab|labs|laborator\w*|science|scientists?|chemistry|biology|physics|practicals?|experiment\w*)\b/,
    photos: ['lab-science', 'lab-practical'],
  },
  {
    words:
      /\b(sports?|athlet\w*|inter-?house|race|races|relay|sprint\w*|football|match|tug|track)\b/,
    photos: ['sports-senior-100m', 'sports-relay', 'sports-march-past', 'sports-junior-girls-100m'],
  },
  {
    words:
      /\b(cultur\w*|dance\w*|dancing|festival|heritage|languages?|drama|music|concert|carol\w*|arts?)\b/,
    photos: ['culture-dancers', 'culture-dance-troupe'],
  },
  {
    words: /\b(debat\w*|quiz\w*|speech\w*|public speaking|spelling bee)\b/,
    photos: ['debate-session'],
  },
  {
    words: /\b(talks?|assembl\w*|seminars?|mentor\w*|careers? day)\b/,
    photos: ['school-hall'],
  },
  {
    words: /\b(results?|wassce|waec|neco|bece|exams?|examinations?|credits?|grades?|class of)\b/,
    photos: ['exam-writing'],
  },
  {
    words: /\b(prizes?|awards?|trophy|trophies|gold|winners?|champions?)\b/,
    photos: ['prize-trophies'],
  },
  {
    words: /\b(library|reading|books?|literacy)\b/,
    photos: ['library-stacks', 'library-study-room'],
  },
  {
    words: /\b(geograph\w*|maps?|history)\b/,
    photos: ['class-map-of-nigeria'],
  },
  {
    words: /\b(admissions?|apply|applications?|enrol\w*|entrance|open day|new session)\b/,
    photos: ['class-seated'],
  },
];

const BY_CATEGORY: Record<Category, PhotoKey[]> = {
  ACADEMICS: ['class-physics', 'class-seated'],
  SPORTS: ['sports-senior-100m', 'sports-relay', 'sports-track'],
  ARTS: ['culture-dancers', 'culture-dance-troupe'],
  COMMUNITY: ['school-hall', 'campus-field'],
  ANNOUNCEMENT: ['class-seated', 'campus-field'],
};

/** A small, stable string hash (FNV-1a), so a story keeps its photo. */
const hash = (value: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};

export const autoNewsPhoto = (post: {
  title: string;
  category: string;
  slug: string;
}): PhotoKey => {
  const title = post.title.toLowerCase();
  const topic = TOPICS.find((candidate) => candidate.words.test(title));
  const pool = topic?.photos ?? BY_CATEGORY[post.category as Category] ?? BY_CATEGORY.COMMUNITY;
  return pool[hash(post.slug) % pool.length] ?? 'class-seated';
};
