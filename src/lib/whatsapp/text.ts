/**
 * Understanding what people type to the WhatsApp bot, without any AI. Pure
 * functions: no database, no network.
 */

/** Everything the bot can be asked for by a word, a number or a button. */
export const INTENTS = [
  'menu',
  'human',
  'signout',
  'stop',
  'balance',
  'attendance',
  'homework',
  'results',
  'timetable',
  'child',
  'status',
  'visit',
  'apply',
  'dates',
  'fees',
  'admissions',
  'calendar',
  'news',
  'bus',
  'app',
  'contact',
] as const;

export type Intent = (typeof INTENTS)[number];

/** Answered only to a parent who has proved who they are. */
export const PRIVATE_INTENTS = [
  'balance',
  'attendance',
  'homework',
  'results',
  'timetable',
  'child',
] as const satisfies readonly Intent[];

export type PrivateIntent = (typeof PRIVATE_INTENTS)[number];

export const isPrivateIntent = (intent: string): intent is PrivateIntent =>
  (PRIVATE_INTENTS as readonly string[]).includes(intent);

export const isIntent = (value: string): value is Intent =>
  (INTENTS as readonly string[]).includes(value);

/** Lower case, no accents, punctuation or drawn-out letters: "Ẹ káàárọ̀!" -> "e kaaro". */
export const normalise = (input: string): string =>
  input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9₦/]+/g, ' ')
    .replace(/([a-z])\1{2,}/g, '$1$1')
    .trim();

/**
 * Phrases for each intent, most specific intent first: "application status"
 * must not be taken for "application", nor "my child's fees" for "fees".
 * Whole words only, so "offer" never matches "off".
 */
const PHRASES: [Intent, string[]][] = [
  ['stop', ['stop', 'unsubscribe', 'stop messages', 'leave me alone']],
  ['signout', ['log out', 'logout', 'sign out', 'signout', 'disconnect', 'unlink']],
  [
    'human',
    [
      'agent',
      'human',
      'a person',
      'real person',
      'talk to someone',
      'speak to someone',
      'talk to staff',
      'speak to staff',
      'talk to a person',
      'customer care',
      'call me',
      'complaint',
      'complain',
      'the bursar',
      'the principal',
      'talk to the school',
    ],
  ],
  [
    'balance',
    [
      'balance',
      'outstanding',
      'my invoice',
      'invoice',
      'owe',
      'owing',
      'my fees',
      'child fees',
      'child s fees',
      'receipt',
      'have i paid',
    ],
  ],
  ['attendance', ['attendance', 'absent', 'present today', 'was my child in school', 'late today']],
  ['homework', ['homework', 'home work', 'assignment', 'assignments']],
  ['timetable', ['timetable', 'time table', 'periods', 'lessons today']],
  [
    'results',
    [
      'result',
      'results',
      'report card',
      'report sheet',
      'score',
      'scores',
      'grades',
      'position in class',
    ],
  ],
  [
    'child',
    ['my child', 'my children', 'my son', 'my daughter', 'my ward', 'my wards', 'parent portal'],
  ],
  [
    'status',
    [
      'application status',
      'status',
      'track',
      'my application',
      'check application',
      'check my application',
      'reference number',
      'admission status',
      'have i been admitted',
    ],
  ],
  [
    'visit',
    ['visit', 'tour', 'see the school', 'school tour', 'come to the school', 'book a visit'],
  ],
  [
    'dates',
    [
      'entrance',
      'entrance exam',
      'entrance examination',
      'exam date',
      'assessment date',
      'assessment',
      'screening',
      'when is the exam',
    ],
  ],
  [
    'apply',
    [
      'apply',
      'application form',
      'buy form',
      'form',
      'register',
      'registration',
      'enrol',
      'enroll',
    ],
  ],
  [
    'fees',
    [
      'fee',
      'fees',
      'school fees',
      'tuition',
      'cost',
      'costs',
      'price',
      'prices',
      'how much',
      'amount',
      'pay',
      'payment',
    ],
  ],
  [
    'admissions',
    [
      'admission',
      'admissions',
      'requirements',
      'requirement',
      'jss1',
      'jss 1',
      'sss1',
      'sss 1',
      'ss1',
      'ss 1',
      'join the school',
      'new student',
      'transfer',
      'age limit',
    ],
  ],
  [
    'bus',
    ['bus', 'school bus', 'transport', 'transportation', 'route', 'routes', 'pick up', 'pickup'],
  ],
  [
    'calendar',
    [
      'calendar',
      'term date',
      'term dates',
      'resume',
      'resumption',
      'holiday',
      'holidays',
      'mid term',
      'midterm',
      'break',
      'event',
      'events',
      'open day',
      'vacation',
    ],
  ],
  ['app', ['app', 'the app', 'download', 'install', 'mobile app', 'android app', 'iphone app']],
  ['news', ['news', 'latest', 'update', 'updates']],
  [
    'contact',
    [
      'contact',
      'address',
      'location',
      'located',
      'where',
      'direction',
      'directions',
      'phone number',
      'email',
      'office hours',
      'opening hours',
      'open today',
      'call the school',
    ],
  ],
  [
    'menu',
    [
      'menu',
      'main menu',
      'hi',
      'hii',
      'hello',
      'helloo',
      'hey',
      'start',
      'help',
      'good morning',
      'good afternoon',
      'good evening',
      'good day',
      'greetings',
      'options',
      // Yoruba, Hausa, Igbo and pidgin greetings.
      'bawo',
      'e kaaro',
      'e kaasan',
      'e kaale',
      'ekaaro',
      'ekaasan',
      'sannu',
      'ina kwana',
      'ina wuni',
      'kedu',
      'ndewo',
      'nno',
      'how far',
      'how you dey',
    ],
  ],
];

const contains = (haystack: string, phrase: string) =>
  ` ${haystack} `.includes(` ${phrase.replace(/ {2,}/g, ' ')} `);

/** The intent a message names, or null when nothing in it is recognised. */
export const detectIntent = (input: string): Intent | null => {
  const text = normalise(input);
  if (!text) return null;
  // Polite words around a real question must not turn it into a greeting:
  // "menu" phrases come last, so anything else in the message wins.
  for (const [intent, phrases] of PHRASES) {
    if (phrases.some((phrase) => contains(text, phrase))) return intent;
  }
  return null;
};

/** A sentence rather than a keyword: worth a considered answer when AI is on. */
export const isSentence = (input: string): boolean => normalise(input).split(' ').length > 4;

/** The number someone typed to pick a choice: "2", "2.", "no 2", "option 2". */
export const pickedNumber = (input: string): number | null => {
  const match = /^(?:no|number|option)?\s*(\d{1,2})$/.exec(normalise(input));
  return match?.[1] ? Number.parseInt(match[1], 10) : null;
};

/** A six-digit code, however it is spaced: "123456", "123 456", "code 123-456". */
export const codeIn = (input: string): string | null => {
  const digits = input.replace(/\D/g, '');
  const letters = normalise(input).replace(/\b(code|my|is|the|it|s|pin|otp)\b|[\d\s]/g, '');
  return digits.length === 6 && letters === '' ? digits : null;
};

/** An application reference such as NHC-27-00042, or null. */
export const referenceIn = (input: string): string | null => {
  const match = /[A-Z]{2,5}[-\s/]?\d{2}[-\s/]?\d{4,6}/i.exec(input.trim());
  return match ? match[0].toUpperCase().replace(/[\s/]/g, '-') : null;
};

export const emailIn = (input: string): string | null => {
  const match = /[^\s<>()@,;]+@[^\s<>()@,;]+\.[^\s<>()@,;]+/.exec(input);
  return match ? match[0].replace(/[.]+$/, '').toLowerCase() : null;
};

/** At most `max` characters, cut at a word where possible, ending in an ellipsis. */
export const clip = (text: string, max: number): string => {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.5 ? cut.slice(0, space) : cut).trimEnd()}…`;
};
