import { createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { whatsAppSettingsSchema } from '@/lib/validation/whatsapp';
import { readWebhook, verifySignature } from '@/lib/whatsapp/incoming';
import { addressFields, LIMITS, splitText, toMessages } from '@/lib/whatsapp/messages';
import {
  clip,
  codeIn,
  detectIntent,
  emailIn,
  isSentence,
  normalise,
  pickedNumber,
  referenceIn,
} from '@/lib/whatsapp/text';

describe('understanding messages', () => {
  it.each([
    ['Hi', 'menu'],
    ['Good morning ma', 'menu'],
    ['Ẹ káàárọ̀', 'menu'],
    ['kedu', 'menu'],
    ['How far', 'menu'],
    ['School fees', 'fees'],
    ['how much is JSS 1', 'fees'],
    ['Good morning, how much are the fees?', 'fees'],
    ['APPLICATION STATUS', 'status'],
    ['I want to check my application', 'status'],
    ['application form', 'apply'],
    ['when is the entrance exam', 'dates'],
    ['what are the requirements', 'admissions'],
    ['Where is the school located?', 'contact'],
    ['when is mid-term break', 'calendar'],
    ['do you have a school bus', 'bus'],
    ['I want to speak to someone', 'human'],
    ['agent', 'human'],
    ['my balance', 'balance'],
    ["my child's fees", 'balance'],
    ['any homework today', 'homework'],
    ['report card', 'results'],
    ['attendance', 'attendance'],
    ['timetable', 'timetable'],
    ['my daughter', 'child'],
    ['stop', 'stop'],
    ['DISCONNECT', 'signout'],
  ])('%s means %s', (text, intent) => {
    expect(detectIntent(text)).toBe(intent);
  });

  it.each(['', '   ', '???', 'xyzzy', 'offer letter colour', 'breakfastfees'])(
    'finds nothing in "%s"',
    (text) => {
      expect(detectIntent(text)).toBeNull();
    },
  );

  it('removes accents and punctuation', () => {
    expect(normalise('  Ṣé ó  dára?! ')).toBe('se o dara');
    expect(isSentence('do you accept children from Abuja')).toBe(true);
    expect(isSentence('school fees please')).toBe(false);
  });

  it('reads a typed choice, but not a number inside a sentence', () => {
    expect(pickedNumber('2')).toBe(2);
    expect(pickedNumber(' 10. ')).toBe(10);
    expect(pickedNumber('no 3')).toBe(3);
    expect(pickedNumber('2 children')).toBeNull();
    expect(pickedNumber('123')).toBeNull();
  });

  it('reads a six-digit code however it is typed', () => {
    for (const text of ['123456', '123 456', 'code: 123456', 'My code is 123-456', 'OTP 123456']) {
      expect(codeIn(text)).toBe('123456');
    }
    for (const text of ['12345', '1234567', 'call me on 123456', 'NHC-27-123456', '']) {
      expect(codeIn(text)).toBeNull();
    }
  });

  it('reads references and email addresses', () => {
    expect(referenceIn('my ref is nhc-27-00042 please')).toBe('NHC-27-00042');
    expect(referenceIn('NHC 27 00042')).toBe('NHC-27-00042');
    expect(referenceIn('hello')).toBeNull();
    expect(emailIn('It is Ada.Eze@Example.com.')).toBe('ada.eze@example.com');
    expect(emailIn('no address here')).toBeNull();
  });

  it('clips at a word', () => {
    expect(clip('short', 10)).toBe('short');
    expect(clip('one two three four', 12)).toBe('one two…');
    expect(clip('x'.repeat(50), 10)).toHaveLength(10);
  });
});

describe('building messages', () => {
  const options = (count: number) =>
    Array.from({ length: count }, (_, index) => ({ id: `o${index}`, title: `Choice ${index}` }));

  it('uses plain text, then buttons, then a list', () => {
    expect(toMessages({ text: 'Hello' })).toEqual([
      { type: 'text', text: { body: 'Hello', preview_url: false } },
    ]);
    expect(toMessages({ text: 'Pick', options: options(3) })[0]).toMatchObject({
      interactive: { type: 'button' },
    });
    expect(toMessages({ text: 'Pick', options: options(4) })[0]).toMatchObject({
      interactive: { type: 'list' },
    });
  });

  it('never exceeds Meta’s limits, whatever it is given', () => {
    const long = 'Admission into the senior school for transfer students '.repeat(200);
    for (const count of [0, 1, 3, 4, 14]) {
      const messages = toMessages({
        text: long,
        options: Array.from({ length: count }, (_, index) => ({
          id: `o${index}`,
          title: 'The same very long title for every one of the choices',
          description: long,
        })),
        listButton: 'A label that is much too long for the button',
      });
      for (const message of messages) {
        if (message.type === 'text') {
          expect(message.text.body.length).toBeLessThanOrEqual(LIMITS.text);
          continue;
        }
        const { type, body, action } = message.interactive as {
          type: string;
          body: { text: string };
          action: {
            button?: string;
            buttons?: { reply: { id: string; title: string } }[];
            sections?: { title: string; rows: { title: string; description?: string }[] }[];
          };
        };
        expect(body.text.length).toBeGreaterThan(0);
        expect(body.text.length).toBeLessThanOrEqual(
          type === 'button' ? LIMITS.buttonBody : LIMITS.listBody,
        );
        const titles =
          action.buttons?.map((entry) => entry.reply.title) ??
          action.sections?.flatMap((section) => section.rows.map((row) => row.title)) ??
          [];
        expect(titles.length).toBeLessThanOrEqual(type === 'button' ? LIMITS.buttons : LIMITS.rows);
        // Meta refuses two buttons with one label.
        expect(new Set(titles.map((title) => title.toLowerCase())).size).toBe(titles.length);
        for (const title of titles) {
          expect(title.length).toBeLessThanOrEqual(
            type === 'button' ? LIMITS.buttonTitle : LIMITS.rowTitle,
          );
        }
        for (const row of action.sections?.[0]?.rows ?? []) {
          expect((row.description ?? '').length).toBeLessThanOrEqual(LIMITS.rowDescription);
        }
        if (action.button) expect(action.button.length).toBeLessThanOrEqual(LIMITS.buttonTitle);
      }
      // Nothing of the answer is lost in the splitting.
      const said = messages
        .map((message) =>
          message.type === 'text'
            ? message.text.body
            : (message.interactive.body as { text: string }).text,
        )
        .join(' ');
      expect(said.replace(/\s+/g, ' ').trim()).toBe(long.replace(/\s+/g, ' ').trim());
    }
  });

  it('never cuts a label short to make it a button: two terms could look the same', () => {
    const [message] = toMessages({
      text: 'Which result?',
      options: [
        { id: 'a', title: 'First term, 2026/2027' },
        { id: 'b', title: 'First term, 2025/2026' },
      ],
    });
    expect(message).toMatchObject({ interactive: { type: 'list' } });
    expect(JSON.stringify(message)).toContain('First term, 2026/2027');
    expect(JSON.stringify(message)).toContain('First term, 2025/2026');
  });

  it('asks for a number with WhatsApp’s own button', () => {
    expect(toMessages({ text: 'Share your number', askPhone: true })).toEqual([
      {
        type: 'interactive',
        interactive: {
          type: 'request_contact_info',
          body: { text: 'Share your number' },
          action: { name: 'request_contact_info' },
        },
      },
    ]);
  });

  it('splits without breaking words', () => {
    const parts = splitText('alpha beta gamma delta', 11);
    expect(parts.every((part) => part.length <= 11)).toBe(true);
    expect(parts.join(' ')).toBe('alpha beta gamma delta');
  });

  it('addresses a phone number, or Meta’s id when there is none', () => {
    expect(addressFields({ phone: '+2348031112222', userId: 'NG.1' })).toEqual({
      to: '2348031112222',
    });
    expect(addressFields({ phone: null, userId: 'NG.1' })).toEqual({ recipient: 'NG.1' });
  });
});

const PHONE_ID = '1065';
const hook = (value: Record<string, unknown>, phoneId = PHONE_ID) => ({
  object: 'whatsapp_business_account',
  entry: [
    {
      id: 'waba',
      changes: [
        {
          field: 'messages',
          value: {
            messaging_product: 'whatsapp',
            metadata: { display_phone_number: '2348000000000', phone_number_id: phoneId },
            ...value,
          },
        },
      ],
    },
  ],
});
const contact = { profile: { name: 'Ngozi Eze' }, wa_id: '2348031112222', user_id: 'NG.77' };
const text = (extra: Record<string, unknown> = {}) => ({
  from: '2348031112222',
  from_user_id: 'NG.77',
  id: 'wamid.1',
  timestamp: '1764590400',
  type: 'text',
  text: { body: ' Hello ' },
  ...extra,
});

describe('reading what Meta sends', () => {
  it('reads a text message with the phone number and Meta’s id', () => {
    const { messages } = readWebhook(hook({ contacts: [contact], messages: [text()] }), PHONE_ID);
    expect(messages).toEqual([
      {
        id: 'wamid.1',
        phone: '+2348031112222',
        userId: 'NG.77',
        name: 'Ngozi Eze',
        sentAt: new Date(1764590400 * 1000),
        text: 'Hello',
        optionId: null,
        sharedPhone: null,
        media: null,
      },
    ]);
  });

  it('works without a phone number, as Meta sends for people with a username', () => {
    const { messages } = readWebhook(
      hook({
        contacts: [{ profile: { name: 'Ada' }, user_id: 'NG.77' }],
        messages: [text({ from: undefined })],
      }),
      PHONE_ID,
    );
    expect(messages[0]).toMatchObject({ phone: null, userId: 'NG.77', name: 'Ada' });
  });

  it('works without Meta’s id, as older apps send', () => {
    const { messages } = readWebhook(
      hook({
        contacts: [{ wa_id: '2348031112222' }],
        messages: [text({ from_user_id: undefined })],
      }),
      PHONE_ID,
    );
    expect(messages[0]).toMatchObject({ phone: '+2348031112222', userId: null });
  });

  it('reads taps on buttons and lists', () => {
    const { messages } = readWebhook(
      hook({
        contacts: [contact],
        messages: [
          text({
            type: 'interactive',
            interactive: { type: 'button_reply', button_reply: { id: 'fees', title: 'Fees' } },
          }),
          text({
            id: 'wamid.2',
            type: 'interactive',
            interactive: { type: 'list_reply', list_reply: { id: 'c:balance:1', title: 'Ada' } },
          }),
        ],
      }),
      PHONE_ID,
    );
    expect(messages.map((message) => message.optionId)).toEqual(['fees', 'c:balance:1']);
  });

  it('trusts a number only when it was shared with the request button', () => {
    const shared = (origin: string) =>
      readWebhook(
        hook({
          contacts: [{ user_id: 'NG.77' }],
          messages: [
            text({
              from: undefined,
              type: 'contacts',
              contacts: [{ origin, phones: [{ phone: '+234', wa_id: '2348039998888' }] }],
            }),
          ],
        }),
        PHONE_ID,
      ).messages[0];
    expect(shared('contact_request')).toMatchObject({ sharedPhone: '+2348039998888', media: null });
    // A contact card from the address book could be anyone's.
    expect(shared('other')).toMatchObject({ sharedPhone: null, media: 'contact' });
    expect(shared('contact_request')?.phone).toBeNull();
  });

  it('names what it cannot read, and skips groups, reactions and other numbers', () => {
    const { messages } = readWebhook(
      hook({
        contacts: [contact],
        messages: [
          text({ type: 'audio', audio: { id: 'x' } }),
          text({ id: 'wamid.2', group_id: 'G1' }),
          text({ id: 'wamid.3', type: 'reaction' }),
          { nonsense: true },
          null,
        ],
      }),
      PHONE_ID,
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ media: 'audio', text: '' });
    expect(
      readWebhook(hook({ contacts: [contact], messages: [text()] }, '999'), PHONE_ID).messages,
    ).toEqual([]);
  });

  it('reads delivery reports', () => {
    const { statuses } = readWebhook(
      hook({
        statuses: [
          { id: 'wamid.a', status: 'delivered', recipient_user_id: 'NG.77' },
          { id: 'wamid.b', status: 'failed', errors: [{ code: 131047, title: 'Re-engagement' }] },
          { id: 'wamid.c', status: 'surprising' },
        ],
      }),
      PHONE_ID,
    );
    expect(statuses).toEqual([
      { id: 'wamid.a', status: 'DELIVERED', error: null },
      { id: 'wamid.b', status: 'FAILED', error: 'Re-engagement' },
    ]);
  });

  it('never throws on rubbish', () => {
    for (const body of [null, 1, 'x', [], {}, { object: 'page', entry: [] }, hook({})]) {
      expect(readWebhook(body, PHONE_ID)).toEqual({ messages: [], statuses: [] });
    }
  });

  it('accepts only Meta’s signature over the exact body', () => {
    const raw = '{"a":1}';
    const signature = `sha256=${createHmac('sha256', 'secret').update(raw).digest('hex')}`;
    expect(verifySignature(raw, signature, 'secret')).toBe(true);
    expect(verifySignature('{"a":2}', signature, 'secret')).toBe(false);
    expect(verifySignature(raw, signature, 'other')).toBe(false);
    expect(verifySignature(raw, null, 'secret')).toBe(false);
    expect(verifySignature(raw, 'sha256=', 'secret')).toBe(false);
    expect(verifySignature(raw, signature.replace('sha256', 'sha1'), 'secret')).toBe(false);
    expect(verifySignature(raw, signature, '')).toBe(false);
  });
});

describe('settings', () => {
  const base = {
    enabled: false,
    phoneNumberId: '',
    botEnabled: true,
    welcome: '',
    aiEnabled: false,
    aiDailyLimit: '200',
    currentPassword: 'x',
  };

  it('accepts its own output, because the form sends what the server parses again', () => {
    const once = whatsAppSettingsSchema.parse({
      ...base,
      accessToken: `EAA${'x'.repeat(60)}`,
      appSecret: 'a'.repeat(32),
      aiKey: `sk-ant-${'x'.repeat(30)}`,
    });
    expect(whatsAppSettingsSchema.parse(once)).toEqual(once);
  });

  it('catches values pasted into the wrong box', () => {
    const problems = (extra: Record<string, unknown>) =>
      whatsAppSettingsSchema.safeParse({ ...base, ...extra }).success;
    expect(problems({ phoneNumberId: '+234 803 111 2222' })).toBe(false);
    expect(problems({ accessToken: 'short' })).toBe(false);
    expect(problems({ appSecret: 'not-hex' })).toBe(false);
    expect(problems({ aiKey: 'sk-live-123' })).toBe(false);
    expect(problems({ aiDailyLimit: '0' })).toBe(false);
    expect(problems({ currentPassword: '' })).toBe(false);
  });
});
