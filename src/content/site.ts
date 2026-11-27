/**
 * Static website copy and navigation. Facts the school edits often (name,
 * contacts, headline numbers) live in the database settings instead; this file
 * holds the longer-lived prose. ALL CONTENT IS SAMPLE CONTENT for a fictional
 * school and should be replaced with the real school's details.
 */

export const PUBLIC_NAV = [
  { href: '/about', label: 'About' },
  { href: '/academics', label: 'Academics' },
  { href: '/admissions', label: 'Admissions' },
  { href: '/student-life', label: 'Student life' },
  { href: '/news', label: 'News' },
  { href: '/events', label: 'Calendar' },
  { href: '/contact', label: 'Contact' },
] as const;

export type PaletteEntry = { href: string; label: string; hint: string; keywords: string };

/** Command palette destinations. Keywords help voice and typed search alike. */
export const PALETTE_ENTRIES: PaletteEntry[] = [
  {
    href: '/admissions/apply',
    label: 'Apply for admission',
    hint: 'Online application, about 10 minutes',
    keywords: 'apply enrol register form jss1 sss1 admission',
  },
  {
    href: '/admissions/status',
    label: 'Check application status',
    hint: 'Use your reference and email',
    keywords: 'status track reference progress offer',
  },
  {
    href: '/admissions#fees',
    label: 'School fees',
    hint: 'Tuition and levies per term',
    keywords: 'fees tuition cost price naira payment',
  },
  {
    href: '/admissions',
    label: 'How admission works',
    hint: 'Steps, requirements, key dates',
    keywords: 'requirements entrance exam assessment steps',
  },
  {
    href: '/events',
    label: 'School calendar',
    hint: 'Term dates and events',
    keywords: 'calendar term dates resumption holiday events sports',
  },
  {
    href: '/news',
    label: 'News',
    hint: 'Latest from the school',
    keywords: 'news stories updates results waec',
  },
  {
    href: '/academics',
    label: 'Academics',
    hint: 'JSS, SSS streams and subjects',
    keywords: 'subjects curriculum science commercial humanities waec neco bece',
  },
  {
    href: '/student-life',
    label: 'Student life',
    hint: 'Clubs, houses, facilities',
    keywords: 'clubs sports houses robotics music facilities boarding',
  },
  {
    href: '/gallery',
    label: 'Photo gallery',
    hint: 'Sports days, trips and celebrations',
    keywords: 'photos pictures gallery album sports day prize giving',
  },
  {
    href: '/academics/results',
    label: 'Exam results',
    hint: 'WAEC, NECO and BECE year by year',
    keywords: 'results waec neco bece wassce credits performance',
  },
  {
    href: '/about',
    label: 'About the school',
    hint: 'History, values, leadership',
    keywords: 'about history mission vision principal leadership',
  },
  {
    href: '/contact',
    label: 'Contact us',
    hint: 'Send a message or book a tour',
    keywords: 'contact phone email address tour visit map',
  },
  {
    href: '/portal/login',
    label: 'Student portal',
    hint: 'Results and notices',
    keywords: 'portal student results report card login',
  },
  {
    href: '/staff/login',
    label: 'Staff sign in',
    hint: 'For teachers and administrators',
    keywords: 'staff teacher admin login dashboard',
  },
  {
    href: '/privacy',
    label: 'Privacy notice',
    hint: 'How we handle personal data',
    keywords: 'privacy ndpr gdpr data protection',
  },
];

export const VALUES = [
  {
    title: 'Knowledge',
    body: 'Rigorous teaching that builds real understanding, not just exam technique, from JSS 1 to SSS 3.',
  },
  {
    title: 'Character',
    body: 'Honesty, discipline and kindness, modelled by staff and expected of every student.',
  },
  {
    title: 'Service',
    body: 'Students lead community projects every term, because learning should make life better for others.',
  },
];

export const MILESTONES = [
  { year: '2004', text: 'Founded in Lekki with 46 students and 9 teachers.' },
  {
    year: '2010',
    text: 'First WASSCE cohort: every candidate passes five subjects including English and Mathematics.',
  },
  { year: '2016', text: 'Senior School block and the library open.' },
  { year: '2022', text: 'Robotics and coding become part of the JSS curriculum.' },
  { year: '2026', text: 'Three new science laboratories open for the senior science stream.' },
];

export const LEADERSHIP = [
  {
    name: 'Mrs. Adaeze Okonkwo',
    role: 'Principal',
    bio: 'Mathematics teacher for 22 years and principal since 2018. M.Ed, University of Lagos.',
  },
  {
    name: 'Mr. Tunde Bakare',
    role: 'Vice Principal, Academics',
    bio: 'Leads curriculum, examinations and records. WAEC examiner in Physics.',
  },
  {
    name: 'Ms. Halima Yusuf',
    role: 'Head of Admissions',
    bio: 'Guides families from first enquiry to the first day of school.',
  },
  {
    name: 'Mr. Chinedu Eze',
    role: 'Head of Student Welfare',
    bio: 'Oversees pastoral care, the house system and student leadership.',
  },
];

export const STREAMS = [
  {
    key: 'SCIENCE',
    name: 'Science',
    summary: 'For future doctors, engineers and scientists.',
    subjects: ['Biology', 'Chemistry', 'Physics', 'Further Mathematics', 'Data Processing'],
  },
  {
    key: 'COMMERCIAL',
    name: 'Commercial',
    summary: 'For future accountants, bankers and entrepreneurs.',
    subjects: ['Economics', 'Financial Accounting', 'Commerce', 'Government', 'Data Processing'],
  },
  {
    key: 'HUMANITIES',
    name: 'Humanities',
    summary: 'For future lawyers, writers and public servants.',
    subjects: [
      'Literature in English',
      'Government',
      'Economics',
      'Christian Religious Studies',
      'Data Processing',
    ],
  },
] as const;

export const JUNIOR_SUBJECTS = [
  'English Language',
  'Mathematics',
  'Basic Science',
  'Basic Technology',
  'Social Studies',
  'Civic Education',
  'Business Studies',
  'Computer Studies',
  'Yoruba Language',
  'Cultural and Creative Arts',
];

export const ADMISSION_STEPS = [
  {
    title: 'Apply online',
    body: 'Complete the form in about ten minutes. You get a reference number by email straight away.',
  },
  {
    title: 'Entrance assessment',
    body: 'Your child sits English, Mathematics and a short general paper on one of our assessment Saturdays.',
  },
  {
    title: 'Family conversation',
    body: 'A short, friendly meeting with the admissions team so we can get to know your child.',
  },
  {
    title: 'Offer and acceptance',
    body: 'Successful applicants receive an offer letter by email. Accept it to secure the place.',
  },
];

export const ADMISSION_REQUIREMENTS = [
  'A recent passport photograph of the applicant',
  'Birth certificate or age declaration',
  'The last two school reports (term or annual)',
  'Transfer letter from the current school (for JSS 2, JSS 3 and SSS 2 entry)',
  'For SSS 1: BECE or Junior WAEC results, or the JSS 3 mock result',
];

export const ADMISSION_FAQ = [
  {
    id: 'age',
    question: 'What age should my child be for JSS 1?',
    answer:
      'Most JSS 1 students are 10 or 11 years old and have completed Primary 5 or Primary 6. We look at readiness, not age alone.',
  },
  {
    id: 'assessment',
    question: 'What does the entrance assessment cover?',
    answer:
      'English and Mathematics at the level of the class your child is leaving, plus a short general paper with reasoning questions. It takes three hours with a break.',
  },
  {
    id: 'transfer',
    question: 'Do you accept transfers in the middle of a session?',
    answer:
      'Yes, when a class has space. Transfer applicants sit the same assessment and bring a transfer letter from their current school.',
  },
  {
    id: 'stream',
    question: 'When do students choose Science, Commercial or Humanities?',
    answer:
      'At the start of SSS 1, guided by JSS 3 results and a conversation with the student and parents. A change of stream is possible in the first half of SSS 1.',
  },
  {
    id: 'fees',
    question: 'Can fees be paid in instalments?',
    answer:
      'Yes. Tuition may be paid in two instalments within a term. Speak to the bursary to agree a plan before resumption.',
  },
];

export const CLUBS = [
  { name: 'Robotics & coding', detail: 'Lagos State STEM Challenge gold, 2026' },
  { name: 'Press club', detail: 'Publishes the termly school magazine' },
  { name: 'Debate & public speaking', detail: 'State semi-finalists' },
  { name: 'Drama & cultural troupe', detail: 'Plays in English, Yoruba and Igbo' },
  { name: 'Orchestra & choir', detail: 'Carol service and end-of-year concert' },
  { name: 'Jets science club', detail: 'Science fairs and field trips' },
  { name: 'Chess', detail: 'Inter-school league every term' },
  { name: 'Young entrepreneurs', detail: 'Runs the Friday tuck-shop market' },
];

export const HOUSES = [
  { name: 'Amber', motto: 'Courage in all things' },
  { name: 'Jade', motto: 'Grow, then give' },
  { name: 'Cobalt', motto: 'Steady and true' },
  { name: 'Coral', motto: 'Together we rise' },
];

export const FACILITIES = [
  {
    name: 'Science laboratories',
    detail: 'Biology, chemistry and physics labs with a preparation room',
  },
  { name: 'ICT and robotics lab', detail: '60 networked computers and robotics kits' },
  { name: 'Library', detail: '12,000 books and a quiet study floor' },
  { name: 'Sports field', detail: 'Football pitch, 200m track and basketball court' },
  { name: 'Sick bay', detail: 'A full-time nurse on duty during school hours' },
  { name: 'Solar backup', detail: 'Lessons continue through power cuts' },
];
