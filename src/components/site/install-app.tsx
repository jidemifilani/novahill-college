'use client';

import {
  Check,
  Download,
  EllipsisVertical,
  ExternalLink,
  Share,
  Smartphone,
  SquarePlus,
} from 'lucide-react';
import { useState, useSyncExternalStore, type ReactNode } from 'react';

import { Button, buttonClasses } from '@/components/ui/button';
import { InlineAlert, SuccessMark } from '@/components/ui/feedback';
import {
  install,
  readDevice,
  serverDevice,
  subscribeInstall,
  type Device,
} from '@/lib/client/install';

const icon = { 'aria-hidden': true, size: 20, strokeWidth: 1.75 } as const;

type Step = { icon?: ReactNode; text: ReactNode };

const steps = (name: string): Record<'ios' | 'samsung' | 'firefox' | 'android', Step[]> => ({
  ios: [
    {
      icon: <Share {...icon} />,
      text: (
        <>
          Tap <strong>Share</strong> (the square with an arrow) at the bottom of Safari, or beside
          the address in Chrome.
        </>
      ),
    },
    {
      icon: <SquarePlus {...icon} />,
      text: (
        <>
          Scroll down and tap <strong>Add to Home Screen</strong>.
        </>
      ),
    },
    {
      icon: <Check {...icon} />,
      text: (
        <>
          Tap <strong>Add</strong>. {name} is now on your home screen.
        </>
      ),
    },
  ],
  android: [
    {
      icon: <EllipsisVertical {...icon} />,
      text: (
        <>
          Tap the <strong>three dots</strong> at the top right of Chrome.
        </>
      ),
    },
    {
      icon: <Download {...icon} />,
      text: (
        <>
          Tap <strong>Add to Home screen</strong>, then <strong>Install</strong>.
        </>
      ),
    },
    {
      icon: <Check {...icon} />,
      text: <>{name} is now with your other apps.</>,
    },
  ],
  samsung: [
    {
      icon: <Download {...icon} />,
      text: (
        <>
          Tap the <strong>download arrow</strong> in the address bar. If you do not see it, open the
          menu (three lines) and tap <strong>Add page to</strong>, then <strong>Home screen</strong>
          .
        </>
      ),
    },
    {
      icon: <Check {...icon} />,
      text: (
        <>
          Tap <strong>Install</strong> or <strong>Add</strong>.
        </>
      ),
    },
  ],
  firefox: [
    {
      icon: <EllipsisVertical {...icon} />,
      text: (
        <>
          Tap the <strong>three dots</strong>.
        </>
      ),
    },
    {
      icon: <Download {...icon} />,
      text: (
        <>
          Tap <strong>Install</strong> or <strong>Add to Home screen</strong>.
        </>
      ),
    },
  ],
});

const StepList = ({ items }: { items: Step[] }) => (
  <ol className="flex flex-col gap-4">
    {items.map((step, index) => (
      <li key={index} className="flex items-start gap-4">
        <span
          aria-hidden
          className="bg-accent-soft text-accent-text grid size-11 shrink-0 place-items-center rounded-full"
        >
          {step.icon}
        </span>
        <span className="text-fg pt-2.5">{step.text}</span>
      </li>
    ))}
  </ol>
);

const HEADING: Partial<Record<Device, string>> = {
  ios: 'On this iPhone or iPad',
  android: 'On this phone',
  samsung: 'On this Samsung phone',
  firefox: 'In Firefox',
};

/** One button where the browser allows it, and exact steps where it does not. */
export const InstallApp = ({ name, start }: { name: string; start: string }) => {
  const device = useSyncExternalStore(subscribeInstall, readDevice, serverDevice);
  const [done, setDone] = useState(false);
  const [declined, setDeclined] = useState(false);
  const all = steps(name);

  if (done) {
    return (
      <div role="status" className="flex flex-col items-start gap-3">
        <SuccessMark />
        <p className="text-fg text-lg font-semibold">{name} is being added to your phone</p>
        <p className="text-muted">Look for it on your home screen or with your other apps.</p>
      </div>
    );
  }
  if (device === 'installed') {
    return (
      <div className="flex flex-col items-start gap-4">
        <InlineAlert tone="success" title="You are using the app" live={false}>
          It is already on this phone.
        </InlineAlert>
        <a href={start} className={buttonClasses('primary', 'md')}>
          Open {name}
        </a>
      </div>
    );
  }
  if (device === 'ready') {
    return (
      <div className="flex flex-col items-start gap-4">
        <Button
          size="lg"
          onClick={async () => {
            setDeclined(false);
            if (await install()) setDone(true);
            else setDeclined(true);
          }}
        >
          <Download aria-hidden size={20} strokeWidth={1.75} /> Install {name}
        </Button>
        <p className="text-muted text-sm">
          Free, and smaller than a photo. Your phone asks once, then the app appears with the
          others.
        </p>
      </div>
    );
  }
  if (device === 'in-app') {
    return (
      <InlineAlert tone="info" title="Open this page in your own browser first" live={false}>
        <span className="flex items-start gap-2">
          <ExternalLink aria-hidden size={20} strokeWidth={1.75} className="mt-0.5 shrink-0" />
          <span>
            You opened the link inside another app, such as WhatsApp or Facebook, which cannot save
            apps. Tap its menu (three dots or the compass) and choose{' '}
            <strong>Open in Chrome</strong> or <strong>Open in Safari</strong>, then come back to
            this step.
          </span>
        </span>
      </InlineAlert>
    );
  }
  if (device === 'desktop') {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-fg flex items-start gap-3">
          <Smartphone
            aria-hidden
            size={24}
            strokeWidth={1.75}
            className="text-accent-text shrink-0"
          />
          Point your phone&apos;s camera at the code on this page and open the link. The phone then
          shows you the button to press.
        </p>
        <p className="text-muted text-sm">
          To keep it on this computer instead, use Chrome or Edge and press the install icon at the
          right of the address bar.
        </p>
      </div>
    );
  }
  // Without scripts, and for the first moment, every phone's steps are there to read.
  const shown: (keyof typeof all)[] =
    device === 'unknown' ? ['android', 'ios'] : declined ? ['android'] : [device];
  return (
    <div className="flex flex-col gap-8">
      {shown.map((key) => (
        <section key={key} aria-label={HEADING[key] ?? key} className="flex flex-col gap-4">
          <h2 className="text-fg text-lg font-semibold">
            {device === 'unknown'
              ? key === 'ios'
                ? 'On an iPhone or iPad'
                : 'On an Android phone'
              : HEADING[key]}
          </h2>
          <StepList items={all[key]} />
        </section>
      ))}
    </div>
  );
};
