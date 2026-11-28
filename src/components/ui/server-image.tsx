import { getImageProps, type ImageProps } from 'next/image';

type ServerImageProps = Omit<ImageProps, 'placeholder' | 'priority' | 'preload' | 'loading'> & {
  /** First-screen photo: load straight away at high priority. */
  eager?: boolean;
};

/**
 * next/image's optimisation (resizing, modern formats, srcset) without its
 * client component, for images rendered on the server. Saves about 5 KB of
 * JavaScript on every page that only shows server-rendered photos
 * (CLAUDE.md section 8 budget).
 *
 * A static import's tiny blurred preview sits behind the photo as its
 * background until the photo arrives, like next/image's placeholder="blur".
 */
export const ServerImage = ({ eager = false, style, ...rest }: ServerImageProps) => {
  const { props } = getImageProps({
    ...rest,
    ...(eager ? { loading: 'eager' as const, fetchPriority: 'high' as const } : {}),
  });
  const blurDataURL =
    typeof rest.src === 'object' && 'blurDataURL' in rest.src ? rest.src.blurDataURL : undefined;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- props come from next/image's getImageProps
    <img
      {...props}
      alt={props.alt}
      style={{
        ...props.style,
        ...style,
        ...(blurDataURL
          ? {
              backgroundImage: `url("${blurDataURL}")`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }
          : {}),
      }}
    />
  );
};
