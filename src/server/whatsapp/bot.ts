import 'server-only';

import { z } from 'zod';

import { RateLimitError } from '@/lib/api/errors';
import { db } from '@/lib/db';
import { APPLICATION_STATUS_LABEL } from '@/lib/labels';
import { toE164 } from '@/lib/phone';
import { formatDateTime, normalizeEmail } from '@/lib/utils';
import type { Option, Reply } from '@/lib/whatsapp/messages';
import {
  codeIn,
  detectIntent,
  emailIn,
  isIntent,
  isPrivateIntent,
  isSentence,
  normalise,
  pickedNumber,
  referenceIn,
  type Intent,
  type PrivateIntent,
} from '@/lib/whatsapp/text';

import { findApplicationStatus } from '../application-service';

import { askClaude, type AiTurn } from './ai';
import { getWhatsAppConfig } from './config';
import {
  attendanceFor,
  balanceFor,
  checkCode,
  CODE_MINUTES,
  homeworkFor,
  linkedParent,
  requestCode,
  resultFor,
  resultTermsFor,
  timetableFor,
  unlinkParent,
  type ChatIdentity,
  type LinkedParent,
} from './family';
import { answers, loadFacts, siteUrl, type Facts } from './knowledge';

/**
 * The WhatsApp bot: given one message and where the conversation stands, what
 * to say and where it stands next. It sends nothing itself (chats.ts does),
 * so the staff area can run the very same bot without WhatsApp.
 */

// ── State ───────────────────────────────────────────────────────────────────

const flowSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('status-reference') }),
  z.object({ kind: z.literal('status-email'), reference: z.string() }),
  z.object({ kind: z.literal('visit') }),
  z.object({ kind: z.literal('verify'), next: z.string() }),
]);
const stateSchema = z.object({
  flow: flowSchema.optional(),
  /** Ids of the choices last offered, so typing "2" picks the second. */
  options: z.array(z.string()).optional(),
  /** The first-message notice has been shown. */
  greeted: z.boolean().optional(),
});
export type ChatState = z.output<typeof stateSchema>;

export const readState = (stored: unknown): ChatState => {
  const parsed = stateSchema.safeParse(stored ?? {});
  return parsed.success ? parsed.data : {};
};

export type BotInput = {
  text: string;
  optionId: string | null;
  /** They just shared their number (already saved on the chat). */
  sharedPhone: boolean;
  media: string | null;
};

export type BotChat = ChatIdentity & { name: string | null; state: unknown };

export type BotResult = {
  replies: Reply[];
  state: ChatState;
  /** A member of staff should take over. */
  handover: boolean;
};

// ── Choices ─────────────────────────────────────────────────────────────────

const LABEL: Partial<Record<Intent, { title: string; description?: string }>> = {
  admissions: { title: 'How to apply', description: 'Steps and what to bring' },
  fees: { title: 'School fees', description: 'Tuition and other charges' },
  dates: { title: 'Entrance dates', description: 'The next entrance assessments' },
  status: { title: 'Application status', description: 'Check with your reference number' },
  child: { title: 'My child', description: 'Fees, results, attendance and homework, for parents' },
  calendar: { title: 'Calendar', description: 'Term dates and events' },
  bus: { title: 'School bus', description: 'Routes, stops and fares' },
  news: { title: 'News', description: 'The latest from the school' },
  visit: { title: 'Book a visit', description: 'See the school for yourself' },
  contact: { title: 'Address and contacts', description: 'Where we are and office hours' },
  human: { title: 'Talk to a person', description: 'A member of staff will reply here' },
  apply: { title: 'Application form' },
  app: { title: 'Get the app' },
  menu: { title: 'Main menu' },
  balance: { title: 'Fees and balance', description: 'What is owed and what is paid' },
  results: { title: 'Results', description: 'Report cards the school has released' },
  attendance: { title: 'Attendance', description: 'This term so far' },
  homework: { title: 'Homework', description: 'What is due' },
  timetable: { title: 'Timetable', description: 'Today’s lessons' },
  signout: { title: 'Disconnect', description: 'Stop showing my child’s details here' },
};

const option = (intent: Intent): Option => ({
  id: intent,
  title: LABEL[intent]?.title ?? intent,
  ...(LABEL[intent]?.description ? { description: LABEL[intent].description } : {}),
});
/** Buttons have no room for a description. */
const button = (intent: Intent): Option => ({ id: intent, title: LABEL[intent]?.title ?? intent });

const MENU: Intent[] = [
  'admissions',
  'fees',
  'dates',
  'status',
  'child',
  'calendar',
  'bus',
  'visit',
  'contact',
  'human',
];
const CHILD_MENU: PrivateIntent[] = ['balance', 'results', 'attendance', 'homework', 'timetable'];

const DETAILS: Record<Exclude<PrivateIntent, 'child' | 'results'>, typeof balanceFor> = {
  balance: balanceFor,
  attendance: attendanceFor,
  homework: homeworkFor,
  timetable: (child) => timetableFor(child),
};

const PRIVATE_NOTE: Record<PrivateIntent, string> = {
  balance: 'Fees and balance',
  attendance: 'Attendance',
  homework: 'Homework',
  timetable: 'Timetable',
  results: 'Report card',
  child: 'Child details',
};

const hidden = (what: PrivateIntent) =>
  `[${PRIVATE_NOTE[what]}, sent to the connected parent. Not kept here.]`;

// ── The bot ─────────────────────────────────────────────────────────────────

class Conversation {
  private facts: Facts | null = null;
  private replies: Reply[] = [];
  private state: ChatState;
  private handover = false;

  constructor(
    private readonly chat: BotChat,
    private readonly input: BotInput,
  ) {
    const { greeted } = readState(chat.state);
    // A flow or a list of choices belongs to the message it was offered with.
    this.state = greeted ? { greeted } : {};
  }

  private async getFacts(): Promise<Facts> {
    this.facts ??= await loadFacts();
    return this.facts;
  }

  private say(text: string, extra: Omit<Reply, 'text'> = {}) {
    this.replies.push({ text, ...extra });
    if (extra.options) this.state.options = extra.options.map((item) => item.id);
  }

  async run(): Promise<BotResult> {
    const before = readState(this.chat.state);
    await this.route(before);
    return { replies: this.replies, state: this.state, handover: this.handover };
  }

  private async route(before: ChatState) {
    const { input } = this;
    if (input.sharedPhone) {
      const next = before.flow?.kind === 'verify' ? before.flow.next : 'child';
      return this.privately(next);
    }
    if (input.media) {
      // Keep their place: a photo in the middle of a question changes nothing.
      this.state = { ...before };
      return this.say(
        'Sorry, I can only read typed messages. Please type your question, or talk to a person.',
        { options: [button('human'), button('menu')] },
      );
    }
    const number = pickedNumber(input.text);
    const chosen =
      input.optionId ?? (number === null ? null : (before.options?.[number - 1] ?? null));
    // In the middle of a question, "2" may be the answer rather than a choice.
    if (chosen && (input.optionId || !before.flow)) return this.choose(chosen);
    if (number === 0) return this.menu();

    const intent = detectIntent(input.text);
    if (before.flow) {
      const left =
        intent === 'menu' || intent === 'human' || intent === 'stop' || intent === 'signout';
      if (normalise(input.text) === 'cancel') {
        this.say('Cancelled.');
        return this.menu();
      }
      if (!left && (await this.continueFlow(before.flow, intent))) return;
    }
    if (!input.text.trim()) return this.menu();

    // Private, staff and status questions never go to the AI.
    const direct =
      intent !== null &&
      (isPrivateIntent(intent) || ['human', 'stop', 'signout', 'status', 'menu'].includes(intent));
    const sentence = isSentence(input.text);
    if (intent && (direct || !sentence) && !(intent === 'menu' && sentence)) {
      return this.choose(intent);
    }
    if (await this.ai()) return;
    if (intent) return this.choose(intent);
    this.say(
      'Sorry, I did not understand that. Choose from the menu, or talk to a person and a member of staff will reply here.',
      { options: [button('menu'), button('human')] },
    );
  }

  // ── Choices ───────────────────────────────────────────────────────────────

  private async choose(id: string): Promise<void> {
    if (isIntent(id)) {
      if (isPrivateIntent(id)) return this.privately(id);
      switch (id) {
        case 'menu':
          return this.menu();
        case 'human':
          return this.human();
        case 'signout':
        case 'stop':
          return this.disconnect(id === 'stop');
        case 'status':
          this.state.flow = { kind: 'status-reference' };
          return this.say(
            'Please type your application reference. It looks like NHC-27-00042 and was shown when you applied. Type MENU to go back.',
          );
        case 'visit':
          return this.visit();
        default:
          return this.answer(id);
      }
    }
    // Choices about a child: "c:<what>:<child>" and "r:<child>:<term>". They
    // are checked against the connected parent's children like any other.
    if (id === 'code' || id.startsWith('c:') || id.startsWith('r:')) return this.privately(id);
    return this.menu();
  }

  private async answer(id: Exclude<Intent, PrivateIntent>): Promise<void> {
    const facts = await this.getFacts();
    const more: Partial<Record<Intent, Intent[]>> = {
      admissions: ['apply', 'dates', 'menu'],
      apply: ['status', 'human', 'menu'],
      dates: ['apply', 'human', 'menu'],
      fees: ['admissions', 'human', 'menu'],
      contact: ['visit', 'human', 'menu'],
      calendar: ['news', 'menu'],
      news: ['calendar', 'menu'],
      bus: ['human', 'menu'],
      app: ['child', 'menu'],
    };
    if (!(id in answers)) return this.menu();
    this.say(answers[id as keyof typeof answers](facts), {
      options: (more[id] ?? ['menu']).map(button),
    });
  }

  private async menu(): Promise<void> {
    const [facts, config] = await Promise.all([this.getFacts(), getWhatsAppConfig()]);
    const { school } = facts;
    const first = !this.state.greeted;
    const name = this.chat.name?.split(/\s+/)[0];
    const lines = [
      config.bot.welcome ||
        `Hello${name ? ` ${name}` : ''}. I am the ${school.schoolName} assistant.`,
      '',
      'Choose from the list, type its number, or ask me a question.',
    ];
    if (facts.demo) {
      lines.push(
        '',
        '_This is a demonstration: the school, its people and its fees are examples._',
      );
    }
    if (first) {
      lines.push(
        '',
        `_I am an automatic assistant. How we look after your messages: ${siteUrl('/privacy')}_`,
      );
      this.state.greeted = true;
    }
    const items = MENU.map((intent) =>
      intent === 'bus' && facts.routes.length === 0 ? 'news' : intent,
    );
    // Numbered in the text too, for phones that do not show the list.
    lines.push('', ...items.map((intent, index) => `${index + 1}. ${LABEL[intent]?.title}`));
    this.say(lines.join('\n'), { options: items.map(option), listButton: 'Open the menu' });
  }

  private async human(): Promise<void> {
    const facts = await this.getFacts();
    this.handover = true;
    this.say(
      `Thank you. A member of staff will reply to you here. ${facts.fill(facts.contact.sidebar.officeHours)}\n\nYou can add more details now. For anything urgent, call ${facts.school.phone}. Type MENU to come back to me.`,
    );
  }

  private async visit(): Promise<void> {
    const facts = await this.getFacts();
    this.state.flow = { kind: 'visit' };
    this.say(
      `${facts.fill(facts.contact.intro.visitBody)}\n\nPlease type your name, the class your child would join and two days that suit you. Type MENU to go back.`,
    );
  }

  private async disconnect(stop: boolean): Promise<void> {
    if (this.chat.guardianId) {
      await unlinkParent(this.chat.guardianId, this.chat.phone ?? 'WhatsApp', this.chat.id);
    }
    this.say(
      stop
        ? 'Understood. I will not write again unless you do. Type MENU whenever you need me.'
        : this.chat.guardianId
          ? 'Disconnected. Your child’s details are no longer available in this chat. Delete the earlier messages if others use this phone.'
          : 'This chat is not connected to a parent account.',
    );
  }

  // ── Questions with several steps ──────────────────────────────────────────

  /** True when the message was used as the answer to the open question. */
  private async continueFlow(
    flow: NonNullable<ChatState['flow']>,
    intent: Intent | null,
  ): Promise<boolean> {
    const { text } = this.input;
    switch (flow.kind) {
      case 'status-reference': {
        const reference = referenceIn(text);
        if (reference) {
          await this.status(reference);
          return true;
        }
        if (intent && intent !== 'status') return false;
        this.state.flow = flow;
        this.say(
          'That does not look like a reference. It looks like NHC-27-00042. Please type it again, or type MENU to go back.',
        );
        return true;
      }
      case 'status-email': {
        const email = emailIn(text);
        if (email) {
          await this.status(flow.reference, email);
          return true;
        }
        if (intent && intent !== 'contact') return false;
        this.state.flow = flow;
        this.say('Please type the email address used on the application, or MENU to go back.');
        return true;
      }
      case 'visit': {
        this.handover = true;
        this.say(
          'Thank you. The admissions team will confirm a day with you here. Type MENU to come back to me.',
        );
        return true;
      }
      case 'verify': {
        const code = codeIn(text);
        if (code) {
          await this.verify(code, flow.next);
          return true;
        }
        if (intent) return false;
        this.state.flow = flow;
        this.say('Please type the six-digit code, or choose below. Type MENU to go back.', {
          options: [{ id: 'code', title: 'Send a new code' }, button('human'), button('menu')],
        });
        return true;
      }
    }
  }

  /** The number on the application is proof enough; otherwise its email address is asked for. */
  private async status(reference: string, email?: string): Promise<void> {
    if (!email) {
      const own = await db.application.findFirst({
        where: { reference, deletedAt: null },
        select: { guardianPhone: true, guardianEmail: true },
      });
      if (!own || !this.chat.phone || toE164(own.guardianPhone) !== this.chat.phone) {
        // The same question whether or not the reference exists.
        this.state.flow = { kind: 'status-email', reference };
        this.say(
          'Thank you. To protect the applicant, please also type the email address used on the application.',
        );
        return;
      }
      email = own.guardianEmail;
    }
    try {
      const found = await findApplicationStatus(reference, normalizeEmail(email), {
        ipAddress: undefined,
        userAgent: 'WhatsApp',
      });
      this.say(
        [
          `*${found.reference}: ${found.applicantFirstName}, ${found.entryLevel}*`,
          `Status: *${APPLICATION_STATUS_LABEL[found.status]}*`,
          found.guidance,
          ...(found.examDate ? ['', `Entrance assessment: ${formatDateTime(found.examDate)}`] : []),
          '',
          `Details, booking and documents: ${siteUrl('/admissions/status')}`,
        ].join('\n'),
        {
          options: [button('human'), button('menu')],
          privateLabel: `[Application status for ${found.reference}. Not kept here.]`,
        },
      );
    } catch (error) {
      if (error instanceof RateLimitError) {
        this.say('Too many tries. Please wait 15 minutes, or talk to a person.', {
          options: [button('human'), button('menu')],
        });
        return;
      }
      this.say(
        'I could not find an application with that reference and email address. Please check both.',
        { options: [button('status'), button('human'), button('menu')] },
      );
    }
  }

  // ── A parent and their child ──────────────────────────────────────────────

  private async privately(id: string): Promise<void> {
    const parent = await linkedParent(this.chat);
    if (!parent || id === 'code') return this.prove(id === 'code' ? 'child' : id);
    if (parent.children.length === 0) {
      return this.say(
        'No current student is linked to your parent account. Please ask the school office.',
        { options: [button('human'), button('menu')] },
      );
    }
    if (id.startsWith('r:')) {
      const [, childId, termId] = id.split(':');
      const child = parent.children.find((entry) => entry.id === childId);
      if (!child || !termId) return this.childMenu(parent);
      this.say(await resultFor(child, termId), {
        privateLabel: hidden('results'),
        options: this.after(child.id, 'results', parent),
      });
      return;
    }
    const [what, childId] = id.startsWith('c:')
      ? [id.split(':')[1] ?? 'child', id.split(':')[2]]
      : [id, undefined];
    if (!isPrivateIntent(what)) return this.menu();
    const child = childId
      ? parent.children.find((entry) => entry.id === childId)
      : parent.children.length === 1
        ? parent.children[0]
        : undefined;
    if (!child) return this.pickChild(parent, what);
    if (what === 'child') return this.childMenu(parent, child.id);
    if (what === 'results') return this.results(parent, child);
    this.say(await DETAILS[what](child), {
      privateLabel: hidden(what),
      options: this.after(child.id, what, parent),
    });
  }

  private pickChild(parent: LinkedParent, what: PrivateIntent) {
    this.say('Which child?', {
      options: [
        ...parent.children.slice(0, 9).map((child) => ({
          id: `c:${what}:${child.id}`,
          title: child.firstName,
          ...(child.className ? { description: child.className } : {}),
        })),
        button('menu'),
      ],
      listButton: 'Choose a child',
      privateLabel: '[List of children, sent to the connected parent. Not kept here.]',
    });
  }

  private childMenu(parent: LinkedParent, childId?: string): void {
    const child = parent.children.find((entry) => entry.id === childId) ?? parent.children[0];
    if (!child) return;
    if (!childId && parent.children.length > 1) return this.pickChild(parent, 'child');
    this.say(
      `Hello ${parent.firstName}. What would you like to see for *${child.firstName}*${child.className ? ` (${child.className})` : ''}?`,
      {
        options: [
          ...CHILD_MENU.map((what) => ({
            ...option(what),
            id: `c:${what}:${child.id}`,
          })),
          ...(parent.children.length > 1
            ? [{ id: 'child', title: 'Another child', description: 'Choose a different child' }]
            : []),
          option('signout'),
          button('menu'),
        ],
        listButton: 'Choose',
        privateLabel: hidden('child'),
      },
    );
  }

  private after(childId: string, shown: PrivateIntent, parent: LinkedParent): Option[] {
    const next = shown === 'balance' ? 'results' : 'balance';
    return [
      { id: `c:${next}:${childId}`, title: LABEL[next]?.title ?? next },
      parent.children.length > 1
        ? { id: 'child', title: 'Another child' }
        : { id: `c:child:${childId}`, title: 'More about my child' },
      button('menu'),
    ];
  }

  private async results(parent: LinkedParent, child: LinkedParent['children'][number]) {
    const terms = await resultTermsFor(child);
    if (terms.length === 0) {
      this.say(`No result has been released for ${child.firstName} yet.`, {
        privateLabel: hidden('results'),
        options: this.after(child.id, 'results', parent),
      });
      return;
    }
    this.say(`Which result for *${child.firstName}*?`, {
      options: [
        ...terms.map((term) => ({
          id: `r:${child.id}:${term.termId}`,
          title: term.label,
        })),
        button('menu'),
      ],
      listButton: 'Choose a term',
      privateLabel: hidden('results'),
    });
  }

  /** Not connected yet, or no longer: ask for the number and a code. */
  private async prove(next: string): Promise<void> {
    this.state.flow = { kind: 'verify', next };
    if (!this.chat.phone) {
      return this.say(
        'To show your child’s details I need to check the phone number on your parent account. Tap the button below to share your number.',
        { askPhone: true },
      );
    }
    const request = await requestCode(this.chat.phone);
    const portal = `sign in to the parent portal, open *My account* and press *Get a WhatsApp code*: ${siteUrl('/parent/account')}`;
    switch (request.outcome) {
      case 'unknown-number':
        delete this.state.flow;
        return this.say(
          `This number is not on a parent account. If you have an account, add this number under My account in the parent portal: ${siteUrl('/parent/account')}\n\nIf you do not, the school office can create one for you.`,
          { options: [button('human'), button('menu')] },
        );
      case 'wait':
        return this.say(
          `I have already sent a code a few times. Please check your email, including spam, or ${portal}`,
        );
      case 'emailed':
        return this.say(
          `To protect your child, I have emailed a six-digit code to ${request.to.join(' and ')}. Type it here within ${CODE_MINUTES} minutes.\n\nNo email? You can also ${portal}`,
          { privateLabel: '[Emailed a one-time code to the parent account.]' },
        );
      case 'portal':
        return this.say(
          `To protect your child, I need a six-digit code. Please ${portal}\n\nThen type the code here.`,
        );
    }
  }

  private async verify(code: string, next: string): Promise<void> {
    if (!this.chat.phone) return this.prove(next);
    const outcome = await checkCode({ id: this.chat.id, phone: this.chat.phone }, code);
    if (outcome === 'too-many') {
      this.say('Too many tries. Please wait 15 minutes, or talk to a person.', {
        options: [button('human'), button('menu')],
      });
      return;
    }
    if (outcome === 'wrong') {
      this.state.flow = { kind: 'verify', next };
      this.say('That code is not right, or it has expired. Please try again.', {
        options: [{ id: 'code', title: 'Send a new code' }, button('human'), button('menu')],
      });
      return;
    }
    const row = await db.whatsAppChat.findUniqueOrThrow({
      where: { id: this.chat.id },
      select: { guardianId: true, linkedUntil: true },
    });
    Object.assign(this.chat, row);
    this.say(
      'Thank you, you are connected for 30 days. Anyone who can open this chat can see what I send here, so keep your phone locked. Type DISCONNECT to end it.',
    );
    return this.privately(next === 'code' ? 'child' : next);
  }

  // ── AI ────────────────────────────────────────────────────────────────────

  private async ai(): Promise<boolean> {
    const { ai } = await getWhatsAppConfig();
    if (!ai.enabled) return false;
    // Only the questions Claude has already answered in this chat, with its
    // answers. Nothing said to staff or to the menu ever becomes part of it.
    const recent = await db.whatsAppMessage.findMany({
      where: { chatId: this.chat.id },
      orderBy: { createdAt: 'desc' },
      take: 12,
      select: { author: true, body: true, isPrivate: true },
    });
    const history: AiTurn[] = recent
      .reverse()
      .flatMap((message, index, all) => {
        const question = all[index - 1];
        return message.author === 'AI' && question?.author === 'CONTACT' && !question.isPrivate
          ? [
              { role: 'user' as const, content: question.body.slice(0, 1000) },
              { role: 'assistant' as const, content: message.body },
            ]
          : [];
      })
      .slice(-6);

    const answer = await askClaude(this.chat.id, this.input.text, history, await this.getFacts());
    if (!answer) return false;
    this.say(answer.reply, {
      author: 'AI',
      options: [
        ...(answer.next === 'none' ? [] : [button(answer.next)]),
        ...(answer.next === 'human' ? [] : [button('human')]),
        button('menu'),
      ],
    });
    return true;
  }
}

/** What to answer, and where the conversation stands afterwards. */
export const respond = async (chat: BotChat, input: BotInput): Promise<BotResult> =>
  new Conversation(chat, input).run();
