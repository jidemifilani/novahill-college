import { headers } from 'next/headers';

/**
 * Chrome, Edge and Samsung Internet offer to install the site once, early,
 * and the offer is lost if nobody is listening. These few lines keep it for
 * the Install button. Inline, so they run before the page's own scripts and
 * add nothing to their size.
 */
const CATCH = `addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.nhcInstall=e;dispatchEvent(new Event('nhc-install'))});addEventListener('appinstalled',function(){window.nhcInstall=null;dispatchEvent(new Event('nhc-install'))})`;

export const InstallCatcher = async () => {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <script
      id="install-catcher"
      {...(nonce ? { nonce } : {})}
      // Browsers hide a nonce once read, which React would report as a difference.
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: CATCH }}
    />
  );
};
