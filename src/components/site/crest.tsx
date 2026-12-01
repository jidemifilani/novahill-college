import { ServerImage } from '@/components/ui/server-image';
import { getSiteLogo } from '@/server/site-settings';

/**
 * The school mark, decorative next to the name: the logo chosen under Website
 * -> Site theme, or the drawn crest (a shield with a rising arc) without one.
 */
export const Crest = async ({ size = 36 }: { size?: number }) => {
  const logo = await getSiteLogo();
  if (!logo) return <DrawnCrest size={size} />;
  return (
    <ServerImage
      src={logo.src}
      alt=""
      width={logo.width}
      height={logo.height}
      sizes={`${size * 3}px`}
      style={{
        height: size,
        // A width of its own, so no flex column can stretch it.
        width: Math.min(size * 3, Math.round((size * logo.width) / logo.height)),
      }}
      className="shrink-0 object-contain"
    />
  );
};

const DrawnCrest = ({ size }: { size: number }) => (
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
