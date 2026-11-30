/**
 * Where each website photo came from (src/assets/photos). Plain data, so the
 * seed can use it as well as the website.
 *
 * SAMPLE PHOTOS: freely licensed pictures from Wikimedia Commons, credited on
 * /credits as their licences require. They show other schools' students and
 * events, so a real school should replace them with its own photos, taken
 * with parents' consent, before launch.
 */

export type PhotoCredit = {
  alt: string;
  title: string;
  author: string;
  license: string;
  licenseUrl: string;
  source: string;
};

export const PHOTO_CREDITS = {
  'sports-senior-100m': {
    alt: 'Senior boys sprinting down the red-earth track in the 100 metres',
    title: '100 meters, Senior Boys racing event 02',
    author: 'Arch-Angel Raphael the Artist',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:100_meters,_Senior_Boys_racing_event_02.jpg',
  },
  'sports-junior-girls-100m': {
    alt: 'Junior girls racing in the 100 metres as the crowd watches from the far side',
    title: '100 meters, Junior Girls racing event 02',
    author: 'Arch-Angel Raphael the Artist',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:100_meters,_Junior_Girls_racing_event_02.jpg',
  },
  'sports-relay': {
    alt: 'Relay runners in house colours reaching for the baton',
    title: '400 meters relay race',
    author: 'Arch-Angel Raphael the Artist',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:400_meters_relay_race.jpg',
  },
  'sports-tug-of-war': {
    alt: 'Green house leaning back hard in the tug of war',
    title: 'Inter-house sports- tug of war',
    author: 'Uzoma Ozurumba',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Inter-house_sports-_tug_of_war.jpg',
  },
  'sports-tug-of-war-rope': {
    alt: 'The tug-of-war rope pulled tight between two house teams',
    title: 'Inter-house sports- tug of war 2',
    author: 'Uzoma Ozurumba',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Inter-house_sports-_tug_of_war_2.jpg',
  },
  'sports-march-past': {
    alt: 'Students in red rehearsing the march past before sports day',
    title: 'All Female Match Past practice session of Annunciation Secondary School, Red House 01',
    author: 'Arch-Angel Raphael the Artist',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source:
      'https://commons.wikimedia.org/wiki/File:All_Female_Match_Past_practice_session_of_Annunciation_Secondary_School,_Red_House_01.jpg',
  },
  'sports-track': {
    alt: 'The sports field marked out in lanes, with shade tents for spectators',
    title: 'The Playground of Annunciation Secondary School',
    author: 'Arch-Angel Raphael the Artist',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source:
      'https://commons.wikimedia.org/wiki/File:The_Playground_of_Annunciation_Secondary_School.jpg',
  },
  'sports-distance-race': {
    alt: 'Runners spread out across the field in a long-distance race',
    title: 'The race for the swift',
    author: 'Fowosire Damilola',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:The_race_for_the_swift.jpg',
  },
  'prize-trophies': {
    alt: 'Gold trophies lined up for the inter-house sports prize-giving',
    title:
      'Sports Trophies for inter-house sporting competition held in Annunciation Secondary School',
    author: 'Arch-Angel Raphael the Artist',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source:
      'https://commons.wikimedia.org/wiki/File:Sports_Trophies_for_inter-house_sporting_competition_held_in_Annunciation_Secondary_School.jpg',
  },
  'culture-dance-troupe': {
    alt: 'A girls cultural dance troupe performing on the sports field',
    title: 'An all-Female Cultural Dance Troupe, from Annunciation Secondary School 02',
    author: 'Arch-Angel Raphael the Artist',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source:
      'https://commons.wikimedia.org/wiki/File:An_all-Female_Cultural_Dance_Troupe,_from_Annunciation_Secondary_School_02.jpg',
  },
  'culture-dancers': {
    alt: 'Dancers in matching wrappers and beads in the middle of a performance',
    title: 'An all-Female Cultural Dance Troupe, from Annunciation Secondary School 01',
    author: 'Arch-Angel Raphael the Artist',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source:
      'https://commons.wikimedia.org/wiki/File:An_all-Female_Cultural_Dance_Troupe,_from_Annunciation_Secondary_School_01.jpg',
  },
  assembly: {
    alt: 'Students in uniform gathered for morning assembly',
    title: 'GDJSS Daura, Katsina state, Nigeria',
    author: 'Badonikelvin',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:GDJSS_Daura,_Katsina_state,_Nigeria.jpg',
  },
  'class-physics': {
    alt: 'A physics lesson: students in uniform face the chalkboard as the teacher writes',
    title: 'A physics teacher',
    author: 'Oni Idowu',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:A_physics_teacher.jpg',
  },
  'class-whiteboard': {
    alt: 'A teacher writing notes on the whiteboard during a senior class',
    title: 'A teacher writing on the board',
    author: 'Oni Idowu',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:A_teacher_writing_on_the_board.jpg',
  },
  'class-map-of-nigeria': {
    alt: 'A teacher pointing to a chalk map of the states of Nigeria',
    title: 'A chalk drawing of the map of Nigeria',
    author: 'Ibjaja055',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:A_chalk_drawing_of_the_map_of_Nigeria.jpg',
  },
  'ict-library-computers': {
    alt: 'Pupils working at computers in the library during an ICT practical',
    title: 'My CorelDraw practical class with my school pupil in September, 2016',
    author: 'Chichriso',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source:
      'https://commons.wikimedia.org/wiki/File:My_CorelDraw_practical_class_with_my_school_pupil_in_September,_2016.jpg',
  },
  'ict-laptops': {
    alt: 'A teacher guiding students as they work on laptops',
    title: 'Introducing digital classroom',
    author: 'Advancedsolver',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Introducing_digital_classroom.jpg',
  },
  'class-seated': {
    alt: 'Students seated at their desks in a bright classroom',
    title: 'Akinorun Grammar School I',
    author: 'Ogundele1',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Akinorun_Grammar_School_I.jpg',
  },
  'classroom-empty': {
    alt: 'An empty classroom with rows of wooden desks',
    title: 'Class room in developing countries',
    author: 'Labeiorhuan',
    license: 'CC0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
    source: 'https://commons.wikimedia.org/wiki/File:Class_room_in_developing_countries.jpg',
  },
  'exam-hall': {
    alt: 'Candidates writing an examination in a quiet hall, seen from behind',
    title:
      'BACK VIEW OF STUDENTS WRITING EXAMINATION IN AUGUSTINE UNIVERSITY, ILARA EPE, EPE, LAGOS STATE',
    author: 'Addjimedu',
    license: 'CC0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
    source:
      'https://commons.wikimedia.org/wiki/File:BACK_VIEW_OF_STUDENTS_WRITING_EXAMINATION_IN_AUGUSTINE_UNIVERSITY,_ILARA_EPE,_EPE,_LAGOS_STATE.jpg',
  },
  'lab-science': {
    alt: 'Students at the benches of a science laboratory with sinks and gas taps',
    title: 'A classroom of students (7138907393)',
    author: 'DFID - UK Department for International Development',
    license: 'CC BY-SA 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0',
    source: 'https://commons.wikimedia.org/wiki/File:A_classroom_of_students_(7138907393).jpg',
  },
  'lab-practical': {
    alt: 'Students in lab coats carrying out a practical at a shared bench',
    title: 'Young and Upcoming Scientist 02',
    author: 'Mistaiyke',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Young_and_Upcoming_Scientist_02.jpg',
  },
  'library-stacks': {
    alt: 'Library shelves stocked with textbooks and reference books',
    title: 'The School Library2024',
    author: 'Oby Ezeilo',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:The_School_Library2024.jpg',
  },
  'library-study-room': {
    alt: 'A quiet study room with long tables and chairs',
    title: 'First floor of the LBS Library',
    author: 'Nonyeluchu',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:First_floor_of_the_LBS_Library.jpg',
  },
  'campus-field': {
    alt: 'The school field with classroom blocks along its edge',
    title: 'Government secondary school',
    author: 'Fatimah Bello',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Government_secondary_school.jpg',
  },
  'campus-buildings': {
    alt: 'A wide view across the playing field to the school buildings',
    title: 'Ujuolen Secondary School',
    author: 'Hackesan',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Ujuolen_Secondary_School.jpg',
  },
  'school-hall': {
    alt: 'Students listening to a talk in the school hall',
    title: 'Mentoring project In Secondary Schools 2025 - During class session 03',
    author: 'Dfertileplain',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source:
      'https://commons.wikimedia.org/wiki/File:Mentoring_project_In_Secondary_Schools_2025_-_During_class_session_03.jpg',
  },
  'robotics-rover': {
    alt: 'A student-built robot rover on a model street at a secondary school STEM fair',
    title: 'Images from Stem Fair 2026 for Secondary Schools in Niger Delta (160) (cropped)',
    author: 'ElemePodcast',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source:
      'https://commons.wikimedia.org/wiki/File:Images_from_Stem_Fair_2026_for_Secondary_Schools_in_Niger_Delta_(160).jpg',
  },
  'debate-session': {
    alt: 'A student speaking to classmates during a debate in the library',
    title: 'Library Debate session',
    author: 'Joshua Olal Believer',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Library_Debate_session.jpg',
  },
  'exam-writing': {
    alt: 'A student in a white shirt filling in an examination answer sheet',
    title: 'Hand-writing-exam-classroom',
    author: 'Alison wood',
    license: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0',
    source: 'https://commons.wikimedia.org/wiki/File:Hand-writing-exam-classroom.jpg',
  },
} as const satisfies Record<string, PhotoCredit>;

export type PhotoKey = keyof typeof PHOTO_CREDITS;

/** A short credit line, e.g. "Photo: Oni Idowu, CC BY-SA 4.0". */
export const creditLine = (key: PhotoKey): string => {
  const { author, license } = PHOTO_CREDITS[key];
  return `Photo: ${author}, ${license}`;
};
