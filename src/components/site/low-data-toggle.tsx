'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Switch } from '@/components/ui/switch';
import { LITE_COOKIE } from '@/lib/low-data';

/**
 * Footer switch for low-data mode. The cookie is a preference, not tracking:
 * it is read on the server so the next page arrives already lighter.
 */
export const LowDataToggle = ({ initial }: { initial: boolean }) => {
  const router = useRouter();
  const [on, setOn] = useState(initial);

  return (
    <Switch
      id="low-data-mode"
      checked={on}
      onCheckedChange={(value) => {
        setOn(value);
        document.cookie = `${LITE_COOKIE}=${value ? '1' : '0'}; Path=/; Max-Age=31536000; SameSite=Lax`;
        if (value) document.documentElement.setAttribute('data-lite', '');
        else document.documentElement.removeAttribute('data-lite');
        router.refresh();
      }}
      label="Low-data mode"
      description="Smaller photos and no background effects."
    />
  );
};
