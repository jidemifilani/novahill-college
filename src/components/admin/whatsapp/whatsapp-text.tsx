import { Fragment, type ReactNode } from 'react';

/**
 * A message as WhatsApp shows it: *bold*, _italic_ and links. Built from
 * pieces of text, never from HTML, so nothing a person types can run.
 */
const PIECES = /(https?:\/\/[^\s<>"']+|\*[^*\n]+\*|\b_[^_\n]+_\b|_[^_\n]+_)/g;

const piece = (part: string): ReactNode => {
  if (/^https?:\/\//.test(part)) {
    const [, url = part, rest = ''] = /^(.*?)([.,!?)]*)$/.exec(part) ?? [];
    return (
      <>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="[overflow-wrap:anywhere] underline underline-offset-2"
        >
          {url}
        </a>
        {rest}
      </>
    );
  }
  if (/^\*[^*]+\*$/.test(part)) return <strong>{part.slice(1, -1)}</strong>;
  if (/^_[^_]+_$/.test(part)) return <em>{part.slice(1, -1)}</em>;
  return part;
};

export const WhatsAppText = ({ children }: { children: string }) => (
  <p className="text-[0.9375rem] leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line">
    {children.split(PIECES).map((part, index) => (
      <Fragment key={index}>{piece(part)}</Fragment>
    ))}
  </p>
);

/** One speech bubble. The person writing is on the left, the school on the right. */
export const Bubble = ({
  side,
  who,
  children,
}: {
  side: 'contact' | 'school';
  who: ReactNode;
  children: ReactNode;
}) => (
  <div
    className={
      side === 'contact'
        ? 'border-line-strong bg-canvas text-fg mr-8 flex max-w-prose flex-col gap-1 self-start rounded-lg rounded-tl-sm border px-4 py-3 sm:mr-16'
        : 'bg-accent-soft text-fg ml-8 flex max-w-prose flex-col gap-1 self-end rounded-lg rounded-tr-sm px-4 py-3 sm:ml-16'
    }
  >
    <p className="text-muted text-xs font-semibold">{who}</p>
    {children}
  </div>
);
