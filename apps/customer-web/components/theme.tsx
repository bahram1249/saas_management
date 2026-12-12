'use client';

import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@abarhost/ui';
import { THEME_COOKIE, type ThemePreference } from '@/lib/cookie-names';
import { setClientCookie } from '@/lib/cookies-client';

type ResolvedTheme = 'light' | 'dark';

function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference === 'light' || preference === 'dark') return preference;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(preference: ThemePreference): void {
  const resolved = resolveTheme(preference);
  document.documentElement.dataset.theme = resolved;
  localStorage.setItem('abarhost-theme', preference);
  setClientCookie(THEME_COOKIE, preference);
}

export function ThemeToggle({ labels }: { labels: { light: string; dark: string } }) {
  const [theme, setTheme] = useState<ResolvedTheme>('light');

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  }, []);

  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    setTheme(next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === 'dark' ? labels.light : labels.dark}
      title={theme === 'dark' ? labels.light : labels.dark}
      className="flex size-9 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50"
    >
      {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  );
}

export function ThemeSelect({
  labels,
}: {
  labels: { light: string; dark: string; system: string };
}) {
  const [value, setValue] = useState<ThemePreference>('system');

  useEffect(() => {
    const stored = localStorage.getItem('abarhost-theme');
    setValue(stored === 'light' || stored === 'dark' ? stored : 'system');
  }, []);

  function choose(next: ThemePreference) {
    applyTheme(next);
    setValue(next);
  }

  const options: Array<{ value: ThemePreference; label: string; icon: React.ReactNode }> = [
    { value: 'light', label: labels.light, icon: <Sun className="size-4" /> },
    { value: 'dark', label: labels.dark, icon: <Moon className="size-4" /> },
    {
      value: 'system',
      label: labels.system,
      icon: <span className="size-4 rounded-full border border-line-strong" />,
    },
  ];

  return (
    <div role="radiogroup" className="grid gap-2 sm:grid-cols-3">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => choose(option.value)}
          className={cn(
            'flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50',
            value === option.value
              ? 'border-accent bg-accent-soft text-accent-ink'
              : 'border-line bg-surface text-ink-soft hover:bg-surface-2',
          )}
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </div>
  );
}
