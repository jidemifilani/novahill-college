import { UserRound } from 'lucide-react';

import { cn } from '@/lib/utils';

const SIZES = {
  sm: 'h-12 w-9 rounded-md',
  md: 'h-32 w-24 rounded-lg',
  lg: 'h-48 w-36 rounded-xl',
} as const;

/**
 * A passport photo (3:4), or a placeholder silhouette. The image comes from
 * the staff-only photo route, so it only ever renders for signed-in staff.
 */
export const StudentPhoto = ({
  src,
  name,
  size = 'sm',
  className,
}: {
  src: string | null;
  name: string;
  size?: keyof typeof SIZES;
  className?: string;
}) =>
  src ? (
    // eslint-disable-next-line @next/next/no-img-element -- private, staff-only image route
    <img
      src={src}
      alt={`Photo of ${name}`}
      // Lists load photos as they scroll in; the sheet and ID cards need them for printing.
      loading={size === 'sm' ? 'lazy' : 'eager'}
      decoding="async"
      className={cn(SIZES[size], 'bg-surface-strong shrink-0 object-cover', className)}
    />
  ) : (
    <span
      role="img"
      aria-label={`No photo of ${name} yet`}
      className={cn(
        SIZES[size],
        'bg-surface-strong text-subtle grid shrink-0 place-items-center',
        className,
      )}
    >
      <UserRound aria-hidden size={size === 'sm' ? 16 : 24} strokeWidth={1.75} />
    </span>
  );
