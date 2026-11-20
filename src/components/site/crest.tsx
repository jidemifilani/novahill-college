/** The school mark: a shield with a rising arc. Decorative next to the name. */
export const Crest = ({ size = 36 }: { size?: number }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 40 40" fill="none">
    <path
      d="M20 2.5 34.5 8v11.2c0 8.6-6.1 15.6-14.5 18.3C11.6 34.8 5.5 27.8 5.5 19.2V8L20 2.5Z"
      fill="var(--color-accent-soft)"
      stroke="var(--color-accent)"
      strokeWidth="1.75"
    />
    <path
      d="M11.5 24.5c2-5.2 5-7.8 8.5-7.8s6.5 2.6 8.5 7.8"
      stroke="var(--color-gold)"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <circle cx="20" cy="12.5" r="2.4" fill="var(--color-gold)" />
    <path
      d="M14 28.5h12"
      stroke="var(--color-fg)"
      strokeOpacity="0.7"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
  </svg>
);
