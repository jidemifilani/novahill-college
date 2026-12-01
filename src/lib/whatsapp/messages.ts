import { clip } from './text';

/**
 * What the bot says, and how it becomes a WhatsApp message. Pure functions.
 * Limits are Meta's (interactive message reference, checked December 2026).
 */

export const LIMITS = {
  text: 4096,
  /** Body of a message with reply buttons. */
  buttonBody: 1024,
  listBody: 4096,
  buttons: 3,
  rows: 10,
  buttonTitle: 20,
  rowTitle: 24,
  rowDescription: 72,
  id: 200,
} as const;

export type Option = { id: string; title: string; description?: string };

export type Reply = {
  text: string;
  /** Up to 3 short ones become buttons, up to 10 a list. Typing the number works too. */
  options?: Option[];
  /** The words on the button that opens a list. */
  listButton?: string;
  /** Asks WhatsApp to show a "share my number" button. */
  askPhone?: boolean;
  /**
   * Set when the text holds a child's details: staff reading the chat see
   * this label instead, and nothing else is stored.
   */
  privateLabel?: string;
  author?: 'BOT' | 'AI';
};

export type Address = { phone: string | null; userId: string | null };

/** Meta takes a phone number as `to`, or its own user id as `recipient`. */
export const addressFields = (address: Address): Record<string, string> =>
  address.phone
    ? { to: address.phone.replace(/^\+/, '') }
    : address.userId
      ? { recipient: address.userId }
      : {};

/** Splits a long answer at paragraph, line or word ends. */
export const splitText = (text: string, max: number = LIMITS.text): string[] => {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    const window = rest.slice(0, max);
    const at = [window.lastIndexOf('\n\n'), window.lastIndexOf('\n'), window.lastIndexOf(' ')].find(
      (index) => index > max * 0.5,
    );
    const end = at ?? max;
    parts.push(rest.slice(0, end).trimEnd());
    rest = rest.slice(end).trimStart();
  }
  if (rest) parts.push(rest);
  return parts;
};

/** Two buttons may not share a label, and no label may be too long. */
const uniqueTitles = (options: Option[], max: number): Option[] => {
  const seen = new Set<string>();
  return options.map((option) => {
    let title = clip(option.title, max);
    for (let n = 2; seen.has(title.toLowerCase()); n += 1) {
      title = `${clip(option.title, max - 2)} ${n}`;
    }
    seen.add(title.toLowerCase());
    return { ...option, title };
  });
};

export type OutgoingBody =
  | { type: 'text'; text: { body: string; preview_url: boolean } }
  | { type: 'interactive'; interactive: Record<string, unknown> };

/** The messages to send, in order, for one reply. */
export const toMessages = (reply: Reply): OutgoingBody[] => {
  const options = reply.options ?? [];
  const asText = (text: string): OutgoingBody => ({
    type: 'text',
    text: { body: text, preview_url: false },
  });
  if (reply.askPhone) {
    return [
      {
        type: 'interactive',
        interactive: {
          type: 'request_contact_info',
          body: { text: clip(reply.text, LIMITS.buttonBody) },
          action: { name: 'request_contact_info' },
        },
      },
    ];
  }
  if (options.length === 0) return splitText(reply.text).map(asText);

  // Buttons have less room than a list: a longer label would be cut short.
  const buttons =
    options.length <= LIMITS.buttons &&
    options.every((option) => option.title.length <= LIMITS.buttonTitle);
  const bodyMax = buttons ? LIMITS.buttonBody : LIMITS.listBody;
  // A long answer goes first as plain text; the choices follow under a short line.
  const parts = splitText(reply.text, bodyMax);
  const last = parts.pop() ?? '';
  const shown = uniqueTitles(
    options.slice(0, LIMITS.rows),
    buttons ? LIMITS.buttonTitle : LIMITS.rowTitle,
  );
  const interactive: OutgoingBody = {
    type: 'interactive',
    interactive: buttons
      ? {
          type: 'button',
          body: { text: last },
          action: {
            buttons: shown.map((option) => ({
              type: 'reply',
              reply: { id: option.id, title: option.title },
            })),
          },
        }
      : {
          type: 'list',
          body: { text: last },
          action: {
            button: clip(reply.listButton ?? 'Choose', LIMITS.buttonTitle),
            sections: [
              {
                title: 'Choose one',
                rows: shown.map((option) => ({
                  id: option.id,
                  title: option.title,
                  ...(option.description
                    ? { description: clip(option.description, LIMITS.rowDescription) }
                    : {}),
                })),
              },
            ],
          },
        },
  };
  return [...parts.map(asText), interactive];
};
