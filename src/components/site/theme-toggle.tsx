'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { THEME_COOKIE, type ThemeChoice } from '@/lib/theme';

/**
 * One button that cycles Dark -> Light -> Match my device. A dropdown would
 * cost every page a menu and positioning library for a three-way choice, so
 * this is the simplest control that keeps the job (CLAUDE.md agent rule 5).
 * The label always says what the button shows now and what it will do next.
 */

const NEXT: Record<ThemeChoice, ThemeChoice> = { dark: 'light', light: 'system', system: 'dark' };
const LABEL: Record<ThemeChoice, string> = {
  dark: 'Dark',
  light: 'Light',
  system: 'Match my device',
};

export const ThemeToggle = ({ initial }: { initial: ThemeChoice }) => {
  const [choice, setChoice] = useState<ThemeChoice>(initial);
  const next = NEXT[choice];

  const apply = (value: ThemeChoice) => {
    setChoice(value);
    const root = document.documentElement;
    if (value === 'system') {
      root.removeAttribute('data-theme');
      document.cookie = `${THEME_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
    } else {
      root.setAttribute('data-theme', value);
      document.cookie = `${THEME_COOKIE}=${value}; Path=/; Max-Age=31536000; SameSite=Lax`;
    }
  };

  const Icon = choice === 'light' ? Sun : choice === 'dark' ? Moon : Monitor;

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => apply(next)}
      aria-label={`Colour theme: ${LABEL[choice]}. Switch to ${LABEL[next]}`}
      title={`Theme: ${LABEL[choice]}`}
    >
      <Icon aria-hidden size={20} strokeWidth={1.75} />
    </Button>
  );
};
