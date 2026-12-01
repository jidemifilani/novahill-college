import { image, list, slides, tags, text, textarea, type PageDef, type PageValue } from './fields';

/**
 * Every editable public page: its sections, their fields, and the default
 * content (what the site shows until someone edits it). Structure only; the
 * figures that come from School settings (name, motto, numbers) and the live
 * data (news, events, fees, results) are edited where they already live.
 *
 * Text may use placeholders such as {school}, {years} or {session}; see
 * TOKENS in fields.ts.
 */

/** The eyebrow and heading most sections share. */
const heading = () => ({
  eyebrow: text('Small label above the heading', 40, { optional: true }),
  title: text('Heading', 120),
});

/**
 * The admissions guide in another language (recommendation 59). Every word
 * on those pages, button labels included, is here, so the school can have a
 * fluent speaker correct the draft translations without touching code.
 */
const admissionsGuide = (language: string, path: string) =>
  ({
    title: `Admissions guide in ${language}`,
    path,
    description: `The admissions guide in ${language}. The original wording is a draft translation: ask a fluent ${language} speaker to check it before you rely on it.`,
    sections: {
      intro: {
        title: 'Top of the page',
        fields: {
          title: text('Headline', 160),
          body: textarea('Introduction', 800),
          english: text('Link back to the English page', 80),
        },
      },
      steps: {
        title: 'Steps',
        fields: {
          title: text('Heading', 120),
          items: list('Steps', {
            itemLabel: 'step',
            min: 1,
            max: 8,
            titleField: 'title',
            fields: { title: text('Step', 80), body: textarea('What happens', 400) },
          }),
        },
      },
      bring: {
        title: 'What to bring',
        fields: { title: text('Heading', 120), items: tags('Things to bring', 'item', 15, 200) },
      },
      fees: {
        title: 'Fees',
        fields: {
          title: text('Heading', 120),
          body: textarea('Text', 500),
          link: text('Link to the fees', 80),
        },
      },
      help: {
        title: 'Help and applying',
        fields: {
          title: text('Heading', 120),
          body: textarea('Text', 500),
          call: text('Call button', 40),
          apply: text('Apply button', 40),
          applyNote: textarea('Note under the apply button', 300),
        },
      },
    },
  }) as const satisfies PageDef;

export const CONTENT_PAGES = {
  home: {
    title: 'Home page',
    path: '/',
    description: 'The slideshow at the top, the headline and every section heading.',
    sections: {
      hero: {
        title: 'Top of the page',
        description: 'The headline panel over the slideshow.',
        fields: {
          title: text('Headline', 120),
          highlight: text('Words on the yellow marker', 60, {
            optional: true,
            hint: 'Copied exactly from the headline, e.g. "confident leaders". Leave empty for none.',
          }),
          intro: textarea('Introduction', 400, { hint: 'Placeholders: {school}, {years}.' }),
          primaryLabel: text('Main button (goes to the application form)', 40),
          secondaryLabel: text('Second link (goes to book a tour)', 40),
          slides: slides(),
        },
      },
      why: {
        title: 'Why families choose us',
        fields: {
          ...heading(),
          resultsTitle: text('Results card heading', 80),
          resultsBody: textarea('Results card text', 300, { hint: 'Placeholder: {waec}.' }),
          streamsTitle: text('Streams card heading', 80),
          streamsBody: textarea('Streams card text', 300),
          streamsLink: text('Streams card link', 40),
          portalTitle: text('Portal card heading', 80),
          portalBody: textarea('Portal card text', 300),
          portalLink: text('Portal card link', 40),
        },
      },
      news: { title: 'News section', fields: heading() },
      pictures: {
        title: 'Pictures section',
        description:
          'Once the photo gallery has albums, the newest appear here; until then these photos do.',
        fields: { ...heading(), photos: slides('Photos') },
      },
      calendar: {
        title: 'Calendar section',
        fields: { ...heading(), intro: textarea('Text under the heading', 200) },
      },
      values: {
        title: 'Values section',
        description:
          'The heading is the motto (School settings); the values are edited on the About page.',
        fields: { eyebrow: text('Small label above the motto', 40, { optional: true }) },
      },
      cta: {
        title: 'Closing banner',
        fields: {
          openTitle: text('Heading while admissions are open', 120, {
            hint: 'Placeholder: {session}.',
          }),
          closedTitle: text('Heading while admissions are closed', 120),
          body: textarea('Text', 300),
          buttonLabel: text('Button', 40),
        },
      },
    },
  },

  about: {
    title: 'About',
    path: '/about',
    description: 'Story, principal’s welcome, values, milestones and the leadership team.',
    sections: {
      hero: {
        title: 'Top of the page',
        fields: {
          eyebrow: text('Small label above the headline', 40, { hint: 'Placeholder: {short}.' }),
          title: text('Headline', 120, { hint: 'Placeholder: {founded}.' }),
          intro: textarea('Introduction', 500, { hint: 'Placeholders: {school}, {students}.' }),
          slides: slides(),
        },
      },
      principal: {
        title: 'Welcome from the principal',
        description: 'The principal’s name comes from School settings.',
        fields: {
          title: text('Heading', 120),
          message: textarea('Message', 2000, {
            rows: 8,
            hint: 'Leave a blank line between paragraphs.',
          }),
          role: text('Title under the name', 60),
          photo: image('Photo of the principal', { optional: true }),
        },
      },
      values: {
        title: 'Values',
        description: 'Also shown on the home page.',
        fields: {
          eyebrow: text('Small label above the motto', 40, { optional: true }),
          items: list('Values', {
            itemLabel: 'value',
            min: 1,
            max: 6,
            titleField: 'title',
            fields: { title: text('Value', 40), body: textarea('What it means', 300) },
          }),
        },
      },
      milestones: {
        title: 'Milestones',
        fields: {
          ...heading(),
          items: list('Milestones', {
            itemLabel: 'milestone',
            min: 1,
            max: 20,
            titleField: 'year',
            fields: { year: text('Year', 10), text: textarea('What happened', 300) },
          }),
        },
      },
      leadership: {
        title: 'Leadership team',
        fields: {
          ...heading(),
          items: list('People', {
            itemLabel: 'person',
            min: 0,
            max: 12,
            titleField: 'name',
            fields: {
              name: text('Name', 80),
              role: text('Role', 80),
              bio: textarea('Short biography', 300),
              photo: image('Photo', {
                optional: true,
                hint: 'Without one, their initials are shown.',
              }),
            },
          }),
        },
      },
    },
  },

  academics: {
    title: 'Academics',
    path: '/academics',
    description: 'Curriculum, junior subjects, the senior streams and how students are assessed.',
    sections: {
      hero: {
        title: 'Top of the page',
        fields: {
          eyebrow: text('Small label above the headline', 40),
          title: text('Headline', 120),
          intro: textarea('Introduction', 500),
          slides: slides(),
        },
      },
      junior: {
        title: 'Junior secondary',
        fields: {
          badge: text('Badge', 40),
          title: text('Heading', 120),
          intro: textarea('Text', 400),
          subjects: tags('Subjects', 'subject', 24, 60),
        },
      },
      streams: {
        title: 'Senior streams',
        fields: {
          ...heading(),
          intro: textarea('Text under the heading', 300),
          items: list('Streams', {
            itemLabel: 'stream',
            min: 1,
            max: 4,
            titleField: 'name',
            fields: {
              name: text('Stream', 40),
              summary: textarea('Who it suits', 200),
              subjects: tags('Subjects', 'subject', 12, 60),
              photo: image('Photo'),
            },
          }),
        },
      },
      assessment: {
        title: 'Assessment',
        description: 'The score breakdown and grade table come from the grading rules.',
        fields: { ...heading(), intro: textarea('Text under the heading', 300) },
      },
    },
  },

  admissions: {
    title: 'Admissions',
    path: '/admissions',
    description: 'How admission works, what to bring, and the questions parents ask.',
    sections: {
      hero: {
        title: 'Top of the page',
        description: 'The small label changes by itself when admissions open or close.',
        fields: {
          title: text('Headline', 120),
          intro: textarea('Introduction', 500),
          photo: image('Photo'),
          photoCaption: text('Photo caption', 80, { optional: true }),
        },
      },
      steps: {
        title: 'Steps to a place',
        fields: {
          ...heading(),
          items: list('Steps', {
            itemLabel: 'step',
            min: 1,
            max: 8,
            titleField: 'title',
            fields: { title: text('Step', 60), body: textarea('What happens', 300) },
          }),
        },
      },
      requirements: {
        title: 'What to bring',
        fields: {
          title: text('Heading', 120),
          items: tags('Things to bring', 'item', 15, 200),
        },
      },
      fees: {
        title: 'Fees section',
        description: 'The fee amounts come from the fee schedule.',
        fields: {
          eyebrow: text('Small label above the heading', 40, { optional: true }),
          intro: textarea('Text under the heading', 300),
        },
      },
      faq: {
        title: 'Questions parents ask',
        fields: {
          ...heading(),
          items: list('Questions', {
            itemLabel: 'question',
            min: 0,
            max: 20,
            titleField: 'question',
            fields: { question: text('Question', 160), answer: textarea('Answer', 800) },
          }),
        },
      },
    },
  },

  studentLife: {
    title: 'Student life',
    path: '/student-life',
    description: 'Clubs, the house system and facilities.',
    sections: {
      hero: {
        title: 'Top of the page',
        fields: {
          eyebrow: text('Small label above the headline', 40),
          title: text('Headline', 120),
          intro: textarea('Introduction', 500),
          slides: slides(),
        },
      },
      clubs: {
        title: 'Clubs and societies',
        fields: {
          ...heading(),
          items: list('Clubs', {
            itemLabel: 'club',
            min: 0,
            max: 24,
            titleField: 'name',
            fields: { name: text('Club', 60), detail: text('One line about it', 120) },
          }),
        },
      },
      houses: {
        title: 'House system',
        fields: {
          ...heading(),
          intro: textarea('Text under the heading', 300),
          items: list('Houses', {
            itemLabel: 'house',
            min: 0,
            max: 8,
            titleField: 'name',
            fields: { name: text('House', 40), motto: text('Motto', 80) },
          }),
        },
      },
      facilities: {
        title: 'Facilities',
        fields: {
          ...heading(),
          items: list('Facilities', {
            itemLabel: 'facility',
            min: 0,
            max: 16,
            titleField: 'name',
            fields: { name: text('Facility', 60), detail: text('One line about it', 160) },
          }),
        },
      },
    },
  },

  contact: {
    title: 'Contact',
    path: '/contact',
    description:
      'The page headings, the photo and the directions. Phone, email and address come from School settings.',
    sections: {
      intro: {
        title: 'Headings',
        fields: {
          title: text('Heading', 120),
          body: textarea('Text under the heading', 300),
          visitTitle: text('Heading when booking a tour', 120),
          visitBody: textarea('Text when booking a tour', 300),
        },
      },
      sidebar: {
        title: 'Beside the form',
        fields: {
          photo: image('Photo'),
          photoCaption: text('Photo caption', 80, { optional: true }),
          officeHours: text('Office hours', 120),
          directionsTitle: text('Directions heading', 60),
          directions: textarea('Directions', 500),
        },
      },
    },
  },

  gallery: {
    title: 'Gallery page',
    path: '/gallery',
    description: 'The heading above the albums. Albums and photos are managed under Gallery.',
    sections: {
      intro: {
        title: 'Top of the page',
        fields: {
          eyebrow: text('Small label above the heading', 40, { optional: true }),
          title: text('Heading', 120),
          body: textarea('Text under the heading', 300),
          photo: image('Picture beside the heading', { optional: true }),
        },
      },
    },
  },

  careers: {
    title: 'Careers page',
    path: '/careers',
    description: 'The text around the vacancies. Vacancies themselves are managed under Careers.',
    sections: {
      intro: {
        title: 'Top of the page',
        fields: {
          eyebrow: text('Small label above the heading', 40, { optional: true }),
          title: text('Heading', 120),
          body: textarea('Text under the heading', 500),
          photo: image('Picture beside the heading', { optional: true }),
        },
      },
      why: {
        title: 'Why work here',
        fields: {
          ...heading(),
          items: list('Reasons', {
            itemLabel: 'reason',
            min: 0,
            max: 6,
            titleField: 'title',
            fields: { title: text('Reason', 60), body: textarea('Explanation', 300) },
          }),
        },
      },
      empty: {
        title: 'When nothing is open',
        fields: {
          title: text('Heading', 120),
          body: textarea('Text', 400),
        },
      },
    },
  },

  alumni: {
    title: 'Alumni page',
    path: '/alumni',
    description: 'The alumni welcome, the ways old students help, and the sign-up form text.',
    sections: {
      hero: {
        title: 'Top of the page',
        fields: {
          eyebrow: text('Small label above the heading', 40, { optional: true }),
          title: text('Heading', 120),
          intro: textarea('Introduction', 500),
          photo: image('Photo'),
        },
      },
      support: {
        title: 'Ways to stay involved',
        fields: {
          ...heading(),
          items: list('Ways', {
            itemLabel: 'way',
            min: 0,
            max: 6,
            titleField: 'title',
            fields: { title: text('Title', 60), body: textarea('Text', 300) },
          }),
        },
      },
      stories: { title: 'Stories section', fields: heading() },
      signup: {
        title: 'Sign-up form',
        fields: {
          title: text('Heading', 120),
          intro: textarea('Text above the form', 400),
        },
      },
    },
  },

  safeguarding: {
    title: 'Safeguarding page',
    path: '/safeguarding',
    description:
      'The safeguarding policy and the text around the confidential reporting form. The lead’s name and email come from School settings.',
    sections: {
      intro: {
        title: 'Top of the page',
        fields: {
          eyebrow: text('Small label above the heading', 40, { optional: true }),
          title: text('Heading', 120),
          body: textarea('Text under the heading', 600),
          photo: image('Picture beside the heading', { optional: true }),
        },
      },
      policy: {
        title: 'The policy',
        fields: {
          title: text('Heading', 120),
          sections: list('Policy sections', {
            itemLabel: 'section',
            min: 1,
            max: 14,
            titleField: 'heading',
            fields: { heading: text('Section heading', 120), body: textarea('Text', 2000) },
          }),
          reviewed: text('Last reviewed (shown under the policy)', 80, { optional: true }),
        },
      },
      report: {
        title: 'Reporting a concern',
        fields: {
          title: text('Heading', 120),
          body: textarea('Text above the form', 800),
          emergency: textarea('Emergency note', 300),
        },
      },
    },
  },

  transport: {
    title: 'School bus page',
    path: '/transport',
    description:
      'The text around the bus routes. Routes, stops, times and fees are managed under School bus.',
    sections: {
      intro: {
        title: 'Top of the page',
        fields: {
          eyebrow: text('Small label above the heading', 40, { optional: true }),
          title: text('Heading', 120),
          body: textarea('Text under the heading', 500),
          photo: image('Picture beside the heading', { optional: true }),
        },
      },
      rules: {
        title: 'How the bus service works',
        fields: {
          title: text('Heading', 120),
          items: tags('Points', 'point', 10, 240),
        },
      },
      booking: {
        title: 'Booking a seat',
        fields: {
          title: text('Heading', 120),
          body: textarea('Text', 400),
        },
      },
    },
  },

  admissionsYoruba: admissionsGuide('Yoruba', '/admissions/yoruba'),
  admissionsHausa: admissionsGuide('Hausa', '/admissions/hausa'),
  admissionsIgbo: admissionsGuide('Igbo', '/admissions/igbo'),
} as const satisfies Record<string, PageDef>;

export type ContentPageKey = keyof typeof CONTENT_PAGES;
export type ContentOf<K extends ContentPageKey> = PageValue<(typeof CONTENT_PAGES)[K]>;

export const CONTENT_PAGE_KEYS = Object.keys(CONTENT_PAGES) as ContentPageKey[];

export const isContentPageKey = (value: string): value is ContentPageKey =>
  Object.hasOwn(CONTENT_PAGES, value);
