import type { ContentOf, ContentPageKey } from './pages';

/**
 * What every editable page shows until someone changes it in the website
 * editor: the original sample copy. ALL OF IT IS SAMPLE CONTENT.
 * Images are "builtin:<photo key>" (src/content/photo-credits.ts) or
 * "media:<id>" (the media library).
 */
export const DEFAULT_CONTENT: { [K in ContentPageKey]: ContentOf<K> } = {
  home: {
    hero: {
      title: 'Where curious minds grow into confident leaders',
      highlight: 'confident leaders',
      intro:
        '{school} is a co-educational day secondary school in Lagos. For over {years} years we have paired strong Nigerian curriculum teaching with science, technology and the arts.',
      primaryLabel: 'Apply for admission',
      secondaryLabel: 'Book a school tour',
      slides: [
        { image: 'builtin:sports-senior-100m', caption: 'Inter-house sports day' },
        { image: 'builtin:class-physics', caption: 'Physics with the senior science class' },
        { image: 'builtin:lab-science', caption: 'Practical work in the science laboratory' },
        { image: 'builtin:culture-dance-troupe', caption: 'Cultural day on the sports field' },
        { image: 'builtin:ict-library-computers', caption: 'An ICT practical in the library' },
      ],
    },
    why: {
      eyebrow: 'Why families choose us',
      title: 'A school that measures what matters',
      resultsTitle: 'Results that open university doors',
      resultsBody:
        '{waec}% of our most recent WASSCE candidates earned five or more credits including English Language and Mathematics.',
      streamsTitle: 'Three senior streams',
      streamsBody:
        'Science, Commercial and Humanities from SSS 1, after a broad junior curriculum with coding and robotics.',
      streamsLink: 'Explore academics',
      portalTitle: 'Results and notices online',
      portalBody:
        'Students sign in to the portal to see report cards as soon as each term is published.',
      portalLink: 'Open the student portal',
    },
    news: { eyebrow: 'News', title: 'Life at the school this term' },
    pictures: {
      eyebrow: 'Student life',
      title: 'Life in pictures',
      photos: [
        { image: 'builtin:culture-dancers', caption: 'Cultural Day on the sports field' },
        { image: 'builtin:lab-practical', caption: 'Practicals in the new laboratories' },
        { image: 'builtin:class-map-of-nigeria', caption: 'Geography: the 36 states' },
      ],
    },
    calendar: {
      eyebrow: 'Calendar',
      title: 'Dates for your diary',
      intro: 'Term dates, sports, parents’ meetings and admissions events.',
    },
    values: { eyebrow: 'Our motto' },
    cta: {
      openTitle: 'Applications for {session} are open',
      closedTitle: 'Join the waiting list',
      body: 'Apply online in about ten minutes and track every step with your reference number.',
      buttonLabel: 'How admission works',
    },
  },

  about: {
    hero: {
      eyebrow: 'About {short}',
      title: 'Founded {founded}. Still learning every day.',
      intro:
        '{school} began with 46 students in a converted family home in Lekki. Today we teach {students} students from JSS 1 to SSS 3, with the same belief we started with: every child can do remarkable things when they are known, stretched and supported.',
      slides: [
        { image: 'builtin:campus-field', caption: 'The school field and classroom blocks' },
        { image: 'builtin:assembly', caption: 'Morning assembly' },
        { image: 'builtin:school-hall', caption: 'A visiting speaker in the school hall' },
        { image: 'builtin:library-study-room', caption: 'The quiet study room' },
        { image: 'builtin:campus-buildings', caption: 'Across the playing field' },
      ],
    },
    principal: {
      title: 'A welcome from the principal',
      message:
        'Choosing a secondary school is one of the most important decisions a family makes. Our promise is simple: your child will be taught well, treated fairly and challenged to become the best version of themselves.\n\nWe are proud of our examination results, but prouder of the young people behind them: students who lead clubs, mentor younger pupils and serve their community. I look forward to welcoming you.',
      role: 'Principal',
      photo: '',
    },
    values: {
      eyebrow: 'What we stand for',
      items: [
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
      ],
    },
    milestones: {
      eyebrow: 'Our story',
      title: 'Milestones',
      items: [
        { year: '2004', text: 'Founded in Lekki with 46 students and 9 teachers.' },
        {
          year: '2010',
          text: 'First WASSCE cohort: every candidate passes five subjects including English and Mathematics.',
        },
        { year: '2016', text: 'Senior School block and the library open.' },
        { year: '2022', text: 'Robotics and coding become part of the JSS curriculum.' },
        {
          year: '2026',
          text: 'Three new science laboratories open for the senior science stream.',
        },
      ],
    },
    leadership: {
      eyebrow: 'Leadership',
      title: 'The team you will meet',
      items: [
        {
          name: 'Mrs. Adaeze Okonkwo',
          role: 'Principal',
          bio: 'Mathematics teacher for 22 years and principal since 2018. M.Ed, University of Lagos.',
          photo: '',
        },
        {
          name: 'Mr. Tunde Bakare',
          role: 'Vice Principal, Academics',
          bio: 'Leads curriculum, examinations and records. WAEC examiner in Physics.',
          photo: '',
        },
        {
          name: 'Ms. Halima Yusuf',
          role: 'Head of Admissions',
          bio: 'Guides families from first enquiry to the first day of school.',
          photo: '',
        },
        {
          name: 'Mr. Chinedu Eze',
          role: 'Head of Student Welfare',
          bio: 'Oversees pastoral care, the house system and student leadership.',
          photo: '',
        },
      ],
    },
  },

  academics: {
    hero: {
      eyebrow: 'Academics',
      title: 'A broad start, then a clear path',
      intro:
        'We follow the Nigerian national curriculum for the 6-3-3-4 system. Three junior years build strong foundations for the Basic Education Certificate Examination. Three senior years prepare students for WASSCE and NECO in the stream that suits them.',
      slides: [
        { image: 'builtin:class-physics', caption: 'Physics with the senior science class' },
        { image: 'builtin:lab-science', caption: 'The science laboratory' },
        { image: 'builtin:ict-laptops', caption: 'Coding in the ICT suite' },
        { image: 'builtin:library-stacks', caption: 'The library' },
        { image: 'builtin:class-seated', caption: 'A junior class at work' },
      ],
    },
    junior: {
      badge: 'JSS 1 to JSS 3',
      title: 'Junior secondary',
      intro:
        'Every junior student takes the same broad programme, including coding and robotics from JSS 1, and sits the BECE at the end of JSS 3.',
      subjects: [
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
      ],
    },
    streams: {
      eyebrow: 'SSS 1 to SSS 3',
      title: 'Senior secondary streams',
      intro:
        'Every senior student takes English Language, Mathematics and Civic Education, plus the subjects of their stream.',
      items: [
        {
          name: 'Science',
          summary: 'For future doctors, engineers and scientists.',
          subjects: ['Biology', 'Chemistry', 'Physics', 'Further Mathematics', 'Data Processing'],
          photo: 'builtin:lab-practical',
        },
        {
          name: 'Commercial',
          summary: 'For future accountants, bankers and entrepreneurs.',
          subjects: [
            'Economics',
            'Financial Accounting',
            'Commerce',
            'Government',
            'Data Processing',
          ],
          photo: 'builtin:class-whiteboard',
        },
        {
          name: 'Humanities',
          summary: 'For future lawyers, writers and public servants.',
          subjects: [
            'Literature in English',
            'Government',
            'Economics',
            'Christian Religious Studies',
            'Data Processing',
          ],
          photo: 'builtin:class-map-of-nigeria',
        },
      ],
    },
    assessment: {
      eyebrow: 'Assessment',
      title: 'How every term is graded',
      intro:
        'Two continuous-assessment tests and an end-of-term examination. Report cards are published on the student portal.',
    },
  },

  admissions: {
    hero: {
      title: 'Joining the school, step by step',
      intro:
        'We admit students into JSS 1 and SSS 1 each September, and into other classes when places are available. The online application takes about ten minutes and there is nothing to pay until your child sits the entrance assessment.',
      photo: 'builtin:class-seated',
      photoCaption: 'Settling into a new classroom',
    },
    steps: {
      eyebrow: 'The process',
      title: 'Four steps to a place',
      items: [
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
      ],
    },
    requirements: {
      title: 'What to bring to the assessment',
      items: [
        'A recent passport photograph of the applicant',
        'Birth certificate or age declaration',
        'The last two school reports (term or annual)',
        'Transfer letter from the current school (for JSS 2, JSS 3 and SSS 2 entry)',
        'For SSS 1: BECE or Junior WAEC results, or the JSS 3 mock result',
      ],
    },
    fees: {
      eyebrow: 'Fees',
      intro:
        'Fees are reviewed once a year. Tuition can be paid in two instalments within a term by agreement with the bursary.',
    },
    faq: {
      eyebrow: 'Questions',
      title: 'What parents ask us',
      items: [
        {
          question: 'What age should my child be for JSS 1?',
          answer:
            'Most JSS 1 students are 10 or 11 years old and have completed Primary 5 or Primary 6. We look at readiness, not age alone.',
        },
        {
          question: 'What does the entrance assessment cover?',
          answer:
            'English and Mathematics at the level of the class your child is leaving, plus a short general paper with reasoning questions. It takes three hours with a break.',
        },
        {
          question: 'Do you accept transfers in the middle of a session?',
          answer:
            'Yes, when a class has space. Transfer applicants sit the same assessment and bring a transfer letter from their current school.',
        },
        {
          question: 'When do students choose Science, Commercial or Humanities?',
          answer:
            'At the start of SSS 1, guided by JSS 3 results and a conversation with the student and parents. A change of stream is possible in the first half of SSS 1.',
        },
        {
          question: 'Can fees be paid in instalments?',
          answer:
            'Yes. Tuition may be paid in two instalments within a term. Speak to the bursary to agree a plan before resumption.',
        },
      ],
    },
  },

  studentLife: {
    hero: {
      eyebrow: 'Student life',
      title: 'Beyond the classroom, every afternoon',
      intro:
        'Every student joins a house, a club and a service project. Afternoons are for robotics, debate, drama, music and sport.',
      slides: [
        { image: 'builtin:sports-tug-of-war', caption: 'Tug of war on sports day' },
        { image: 'builtin:culture-dancers', caption: 'Cultural day dancers' },
        { image: 'builtin:sports-relay', caption: 'The house relay' },
        { image: 'builtin:prize-trophies', caption: 'Trophies for the winning houses' },
        { image: 'builtin:sports-march-past', caption: 'Rehearsing the march past' },
      ],
    },
    clubs: {
      eyebrow: 'Clubs and societies',
      title: 'Find your people',
      items: [
        { name: 'Robotics & coding', detail: 'Lagos State STEM Challenge gold, 2026' },
        { name: 'Press club', detail: 'Publishes the termly school magazine' },
        { name: 'Debate & public speaking', detail: 'State semi-finalists' },
        { name: 'Drama & cultural troupe', detail: 'Plays in English, Yoruba and Igbo' },
        { name: 'Orchestra & choir', detail: 'Carol service and end-of-year concert' },
        { name: 'Jets science club', detail: 'Science fairs and field trips' },
        { name: 'Chess', detail: 'Inter-school league every term' },
        { name: 'Young entrepreneurs', detail: 'Runs the Friday tuck-shop market' },
      ],
    },
    houses: {
      eyebrow: 'The house system',
      title: 'Four houses, one school',
      intro:
        'Houses compete in sport, academics and service across the year. The house cup is presented at the end-of-year concert.',
      items: [
        { name: 'Amber', motto: 'Courage in all things' },
        { name: 'Jade', motto: 'Grow, then give' },
        { name: 'Cobalt', motto: 'Steady and true' },
        { name: 'Coral', motto: 'Together we rise' },
      ],
    },
    facilities: {
      eyebrow: 'Facilities',
      title: 'Built for learning',
      items: [
        {
          name: 'Science laboratories',
          detail: 'Biology, chemistry and physics labs with a preparation room',
        },
        { name: 'ICT and robotics lab', detail: '60 networked computers and robotics kits' },
        { name: 'Library', detail: '12,000 books and a quiet study floor' },
        { name: 'Sports field', detail: 'Football pitch, 200m track and basketball court' },
        { name: 'Sick bay', detail: 'A full-time nurse on duty during school hours' },
        { name: 'Solar backup', detail: 'Lessons continue through power cuts' },
      ],
    },
  },

  contact: {
    intro: {
      title: 'How can we help?',
      body: 'Send a message and the right person will reply, usually within one working day.',
      visitTitle: 'Book a school tour',
      visitBody:
        'Tell us which days suit you. Tours run on weekday mornings and on the first Saturday of each month.',
    },
    sidebar: {
      photo: 'builtin:campus-buildings',
      photoCaption: 'The campus from the playing field',
      officeHours: 'Office hours: Monday to Friday, 7:30 a.m. to 4:00 p.m.',
      directionsTitle: 'Getting here',
      directions:
        'We are off Admiralty Way in Lekki Phase 1, five minutes from the Lekki toll gate. Visitor parking is inside the main gate; please sign in at reception.',
    },
  },

  gallery: {
    intro: {
      photo: '',
      eyebrow: 'Gallery',
      title: 'School life in pictures',
      body: 'Sports days, prize-givings, cultural days and everyday moments in the classroom.',
    },
  },
  careers: {
    intro: {
      photo: 'builtin:school-hall',
      eyebrow: 'Careers',
      title: 'Teach and work at {school}',
      body: 'We look for teachers and staff who care about young people, know their subject and keep learning. Every vacancy is listed here; apply online with your CV.',
    },
    why: {
      eyebrow: 'Why join us',
      title: 'What we offer our staff',
      items: [
        {
          title: 'Small classes',
          body: 'Classes of at most 30 students, so you can know every student you teach.',
        },
        {
          title: 'Training every term',
          body: 'Paid professional development each term, and support to complete TRCN registration and further qualifications.',
        },
        {
          title: 'Fair pay, on time',
          body: 'Salaries paid on the 25th of every month, with pension and health insurance from the first month.',
        },
        {
          title: 'Modern classrooms',
          body: 'Laboratories, an ICT suite and a staff portal for scores, registers and lesson notes.',
        },
      ],
    },
    empty: {
      title: 'No vacancies at the moment',
      body: 'We advertise every post here first. You are welcome to send a CV to the school office at any time; we keep it for six months and contact you if a suitable post opens.',
    },
  },

  alumni: {
    hero: {
      eyebrow: 'Alumni',
      title: 'Once {short}, always {short}',
      intro:
        'Thousands of old students have passed through our gates in {years} years. Join the alumni network to stay in touch with classmates, hear school news and help the students who come after you.',
      photo: 'builtin:prize-trophies',
    },
    support: {
      eyebrow: 'Give back',
      title: 'Ways to stay involved',
      items: [
        {
          title: 'Mentor a student',
          body: 'An hour a month with an SSS student thinking about university and careers.',
        },
        {
          title: 'Give a careers talk',
          body: 'Tell students about your work at our careers day each second term.',
        },
        {
          title: 'Offer work experience',
          body: 'A week of work experience for SSS 2 students during the long vacation.',
        },
        {
          title: 'Support a scholarship',
          body: 'Help a bright student whose family cannot meet the full fees.',
        },
      ],
    },
    stories: { eyebrow: 'Where they are now', title: 'Stories from our alumni' },
    signup: {
      title: 'Join the alumni network',
      intro:
        'Tell us when you left and what you do now. A member of staff confirms each sign-up. We only use your details to keep in touch, and you can ask us to remove them at any time.',
    },
  },

  safeguarding: {
    intro: {
      photo: '',
      eyebrow: 'Safeguarding',
      title: 'Keeping every child safe',
      body: 'The safety and wellbeing of our students comes before everything else. This page sets out how we protect children at {school}, and how anyone can raise a concern in confidence.',
    },
    policy: {
      title: 'Our safeguarding policy',
      sections: [
        {
          heading: 'Our commitment',
          body: 'Every member of staff, volunteer and visitor shares responsibility for keeping children safe. We act in the best interests of the child, follow the Child Rights Act 2003 and the Lagos State Child\u2019s Rights Law, and work with parents, health services and the authorities when a child needs protection.',
        },
        {
          heading: 'The designated safeguarding lead',
          body: 'A senior member of staff is the designated safeguarding lead (DSL), trained to deal with concerns, keep records and contact the relevant agencies. Their name and contact are shown on this page. A deputy acts when the lead is away.',
        },
        {
          heading: 'Safer recruitment and training',
          body: 'All staff are checked before they start: identity, references, qualifications and a police report. Every member of staff completes safeguarding training when they join and every year after that.',
        },
        {
          heading: 'Recognising and responding',
          body: 'Staff are trained to notice signs of abuse, neglect, bullying or harm, and to listen to a child without promising secrecy. They pass every concern to the DSL the same day and write down what they saw or heard.',
        },
        {
          heading: 'Bullying and online safety',
          body: 'Bullying, including online, is never acceptable. Students learn to stay safe online, phones are kept away during lessons, and the school network filters harmful content.',
        },
        {
          heading: 'Confidentiality and records',
          body: 'Concerns are shared only with the people who need to know to protect the child. Records are kept securely and separately from the main student file.',
        },
        {
          heading: 'Concerns about a member of staff',
          body: 'A concern about a member of staff goes straight to the principal, or to the chair of the governing board if it concerns the principal. Staff can raise concerns about colleagues without fear of losing their job.',
        },
      ],
      reviewed: 'Reviewed every September by the governing board.',
    },
    report: {
      title: 'Report a concern in confidence',
      body: 'Use this form if you are worried about a student\u2019s safety or wellbeing, or about how an adult behaves towards students. Only the safeguarding lead and the principal can read it. You may stay anonymous, but if you leave a phone number or email the lead can ask you more and tell you what happens next.',
      emergency:
        'If a child is in immediate danger, call the police on 112 now. Do not wait for a reply to this form.',
    },
  },
  transport: {
    intro: {
      photo: '',
      eyebrow: 'School bus',
      title: 'Getting to school safely',
      body: 'Our buses run every school day on fixed routes across Lekki, Ajah, Victoria Island and Ikoyi. Each bus has a trained driver and a bus attendant, and parents can see their child\u2019s stop in the parent portal.',
    },
    rules: {
      title: 'How the bus service works',
      items: [
        'Students wait at their stop five minutes before the pick-up time; the bus waits at most two minutes.',
        'The bus attendant checks every student on and off the bus against the rider list.',
        'In the afternoon, younger students are handed only to an adult on the pickup list, unless a parent has agreed otherwise in writing.',
        'Seats are paid for by the term, with the school fees. There are no refunds for days not used.',
      ],
    },
    booking: {
      title: 'Booking a seat',
      body: 'Ask the bursary for a seat on the route nearest your home. Seats are limited and go to current riders first, then in the order requests arrive.',
    },
  },
  admissionsYoruba: {
    intro: {
      title: 'Bí ọmọ yín ṣe lè wọlé sí {school}',
      body: '{school} jẹ́ ilé-ẹ̀kọ́ girama fún ọmọkùnrin àti ọmọbìnrin ní Èkó. A ń gba akẹ́kọ̀ọ́ sí kíláàsì JSS 1 títí dé SSS 3. Ojú-ìwé yìí ṣàlàyé bí ìforúkọsílẹ̀ ṣe ń lọ ní èdè Yorùbá.',
      english: 'Ka ojú-ìwé yìí ní èdè Gẹ̀ẹ́sì',
    },
    steps: {
      title: 'Ìgbésẹ̀ mẹ́rin sí ààyè kan',
      items: [
        {
          title: 'Fi ìwé ìbéèrè ránṣẹ́',
          body: 'Ẹ kún fọ́ọ̀mù ìbéèrè lórí ìkànnì wa. Ẹ ó gba nọ́mbà ìtọ́kasí nínú ímeèlì yín.',
        },
        {
          title: 'Ìdánwò àbáwọlé',
          body: 'A ó pè yín láti yan ọjọ́ fún ìdánwò Gẹ̀ẹ́sì àti Ìṣirò, àti ìfọ̀rọ̀wérọ̀ kúkúrú pẹ̀lú ọmọ yín.',
        },
        {
          title: 'Ìfúnni ní ààyè',
          body: 'Bí ọmọ yín bá ṣe dáadáa, a ó fi lẹ́tà ìfúnni ní ààyè ránṣẹ́ sí yín. Ẹ gba ààyè náà nípa sísan owó ìgbàwọlé.',
        },
        {
          title: 'Ìforúkọsílẹ̀',
          body: 'A ó fún ọmọ yín ní nọ́mbà akẹ́kọ̀ọ́ àti kíláàsì, ẹ ó sì lè wọlé sí ojú-ọ̀nà àwọn òbí lórí ayélujára.',
        },
      ],
    },
    bring: {
      title: 'Ohun tí ẹ ó mú wá',
      items: [
        'Ìwé-ẹ̀rí ìbí ọmọ náà',
        'Káàdì èsì ìdánwò méjì tó kẹ́yìn láti ilé-ẹ̀kọ́ tó ti wà tẹ́lẹ̀',
        'Fọ́tò páàsípọ̀ mẹ́rin',
        'Ìwé-ẹ̀rí ìlera tàbí káàdì abẹ́rẹ́ àjẹsára',
        'Ìwé ìdánimọ̀ òbí tàbí alágbàtọ́',
      ],
    },
    fees: {
      title: 'Owó ilé-ẹ̀kọ́',
      body: 'Gbogbo owó ilé-ẹ̀kọ́ wà lórí ojú-ìwé ìgbàwọlé ní èdè Gẹ̀ẹ́sì. Ẹ lè san owó ní sáà kọ̀ọ̀kan, lórí ayélujára tàbí ní ọ́fíìsì owó ilé-ẹ̀kọ́.',
      link: 'Wo owó ilé-ẹ̀kọ́',
    },
    help: {
      title: 'Ṣé ẹ nílò ìrànlọ́wọ́?',
      body: 'Ẹ pè wá tàbí kí ẹ wá sí ọ́fíìsì ìgbàwọlé láti ọjọ́ Ajé sí ọjọ́ Ẹtì, láti aago mẹ́jọ àárọ̀ sí aago mẹ́rin ìrọ̀lẹ́.',
      call: 'Ẹ pè wá',
      apply: 'Bẹ̀rẹ̀ ìbéèrè',
      applyNote: 'Fọ́ọ̀mù ìbéèrè wà ní èdè Gẹ̀ẹ́sì. Bí ẹ bá nílò ìrànlọ́wọ́ láti kún un, ẹ pè wá.',
    },
  },

  admissionsHausa: {
    intro: {
      title: 'Yadda ɗanku zai shiga {school}',
      body: '{school} makarantar sakandare ce ta maza da mata a Legas. Muna ɗaukar ɗalibai daga aji JSS 1 zuwa SSS 3. Wannan shafin yana bayyana matakan neman gurbi da Hausa.',
      english: 'Karanta wannan shafin da Turanci',
    },
    steps: {
      title: 'Matakai huɗu zuwa samun gurbi',
      items: [
        {
          title: 'Cika takardar nema',
          body: 'Ku cika fom ɗin nema a shafinmu na intanet. Za ku karɓi lambar shaida ta imel.',
        },
        {
          title: 'Jarrabawar shiga',
          body: 'Za mu gayyace ku ku zaɓi ranar jarrabawar Turanci da Lissafi, da ɗan gajeren tattaunawa da ɗanku.',
        },
        {
          title: 'Bayar da gurbi',
          body: 'Idan ɗanku ya yi nasara, za mu aiko muku da wasiƙar bayar da gurbi. Ku karɓi gurbin ta hanyar biyan kuɗin karɓa.',
        },
        {
          title: 'Rajista',
          body: 'Za mu ba ɗanku lambar ɗalibi da aji, kuma za ku iya shiga shafin iyaye na intanet.',
        },
      ],
    },
    bring: {
      title: 'Abubuwan da za ku kawo',
      items: [
        'Takardar shaidar haihuwa ta yaron',
        'Katin sakamako biyu na ƙarshe daga makarantarsa ta baya',
        'Hotunan fasfo guda huɗu',
        'Takardar lafiya ko katin allurar rigakafi',
        'Katin shaidar mahaifi ko mai kula da yaron',
      ],
    },
    fees: {
      title: 'Kuɗin makaranta',
      body: 'Dukkan kuɗin makaranta suna kan shafin shiga na Turanci. Kuna iya biya a kowane zangon karatu, ta intanet ko a ofishin kuɗi.',
      link: 'Duba kuɗin makaranta',
    },
    help: {
      title: 'Kuna buƙatar taimako?',
      body: "Ku kira mu ko ku zo ofishin shiga daga Litinin zuwa Juma'a, daga ƙarfe takwas na safe zuwa ƙarfe huɗu na yamma.",
      call: 'Ku kira mu',
      apply: 'Fara nema',
      applyNote:
        'Fom ɗin nema da Turanci yake. Idan kuna buƙatar taimako wajen cike shi, ku kira mu.',
    },
  },

  admissionsIgbo: {
    intro: {
      title: 'Otú nwa gị ga-esi banye {school}',
      body: '{school} bụ ụlọ akwụkwọ sekọndrị maka ụmụ nwoke na ụmụ nwanyị na Legọs. Anyị na-anabata ụmụ akwụkwọ site na JSS 1 ruo SSS 3. Peeji a na-akọwa usoro ịbanye n’asụsụ Igbo.',
      english: 'Gụọ peeji a na Bekee',
    },
    steps: {
      title: 'Usoro anọ iji nweta ohere',
      items: [
        {
          title: 'Ziga arịrịọ',
          body: 'Dejupụta fọm arịrịọ na weebụsaịtị anyị. Ị ga-enweta nọmba ntụaka site na email.',
        },
        {
          title: 'Ule ịbanye',
          body: 'Anyị ga-akpọ gị ka ị họrọ ụbọchị maka ule Bekee na Mgbakọ na Mwepụ, na mkparịta ụka dị mkpirikpi na nwa gị.',
        },
        {
          title: 'Inye ohere',
          body: 'Ọ bụrụ na nwa gị mere nke ọma, anyị ga-ezitere gị akwụkwọ ozi na-enye ohere. Nabata ohere ahụ site n’ịkwụ ụgwọ nnabata.',
        },
        {
          title: 'Ndebanye aha',
          body: 'Anyị ga-enye nwa gị nọmba nwa akwụkwọ na klas, ị ga-enwekwa ike ịbanye n’ọnụ ụzọ ndị nne na nna n’ịntanetị.',
        },
      ],
    },
    bring: {
      title: 'Ihe ị ga-ebute',
      items: [
        'Asambodo ọmụmụ nwa ahụ',
        'Kaadị nsonaazụ abụọ ikpeazụ site n’ụlọ akwụkwọ ochie ya',
        'Foto paspọtụ anọ',
        'Akwụkwọ ahụike ma ọ bụ kaadị ọgwụ mgbochi',
        'Akwụkwọ njirimara nne, nna ma ọ bụ onye nlekọta',
      ],
    },
    fees: {
      title: 'Ụgwọ akwụkwọ',
      body: 'Ụgwọ akwụkwọ niile dị na peeji ịbanye nke Bekee. Ị nwere ike ịkwụ ụgwọ kwa term, n’ịntanetị ma ọ bụ n’ọfịs ụgwọ.',
      link: 'Lee ụgwọ akwụkwọ',
    },
    help: {
      title: 'Ị chọrọ enyemaka?',
      body: 'Kpọọ anyị ma ọ bụ bịa n’ọfịs ịbanye site na Mọnde ruo Fraịde, site n’elekere asatọ nke ụtụtụ ruo elekere anọ nke ehihie.',
      call: 'Kpọọ anyị',
      apply: 'Malite arịrịọ',
      applyNote: 'Fọm arịrịọ dị na Bekee. Ọ bụrụ na ị chọrọ enyemaka iji dejupụta ya, kpọọ anyị.',
    },
  },
};
